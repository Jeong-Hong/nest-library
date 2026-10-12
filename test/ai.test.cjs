'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { Library } = require('../src/store.cjs');
const { AIService, DEFAULTS, validateConfig, normalizedVector, parseTags, requestJSON, dot } = require('../src/ai.cjs');
const turn = () => new Promise(resolve => setImmediate(resolve));
const vector = axis => { const values = Array(768).fill(0); values[axis] = 1; return values; };

function fixture(t, options = {}) {
  const base = path.resolve(__dirname, '../work/test-fixtures'); fs.mkdirSync(base, { recursive: true });
  const root = fs.mkdtempSync(path.join(base, 'nest-ai-'));
  const libraries = [new Library(path.join(root, 'library'))], services = [], calls = [];
  let active = libraries[0];
  const worker = { info: null, stopped: false, async encode(kind, value) { calls.push({ kind, value }); this.info = { device: 'test' }; return vector(kind === 'image' ? 1 : 0); }, stop() { this.stopped = true; this.info = null; } };
  const f = { root, calls, worker, library: active, active: value => active = value,
    add(name = 'own.png', tags = []) { const file = path.join(root, name); fs.writeFileSync(file, 'synthetic fixture ' + name); const item = active.importFiles([file], { tags }).added[0]; assert.ok(item); return item; },
    otherLibrary() { const library = new Library(path.join(root, 'other-library')); libraries.push(library); return library; },
    open(extra = {}) { const service = new AIService(path.join(root, 'data'), () => active, { prepareImage: async () => Buffer.from('prepared PNG'), workerFactory: () => worker, fetcher: async () => new Response(JSON.stringify({ done: true, message: { content: '{"tags":["AI 태그"]}' } })), ...options, ...extra }); services.push(service); return service; },
  };
  f.ai = f.open();
  t.after(async () => { for (const service of services) service.close(); await Promise.all(services.map(service => service.jobPromise).filter(Boolean)); for (const library of libraries) library.close(); assert.ok(path.resolve(root).startsWith(base + path.sep + 'nest-ai-')); fs.rmSync(root, { recursive: true, force: true }); });
  return f;
}
async function job(ai, options) { ai.startJob(options); await ai.jobPromise; return ai.status().job; }

test('AI defaults use the selected local models and require opting into new import processing', () => {
  assert.equal(DEFAULTS.visionModel, 'gemma4:e4b'); assert.match(DEFAULTS.modelPath, /embeddinggemma-2/); assert.equal(DEFAULTS.autoTag, false); assert.equal(DEFAULTS.autoIndex, false);
  for (const patch of [{ ollamaURL: 'https://example.com' }, { ollamaURL: 'http://127.0.0.1:11434/api' }, { ollamaURL: 'http://user:pass@127.0.0.1' }, { pythonPath: 'relative.exe' }, { modelPath: path.resolve('Eagle') }, { visionModel: 'gemma4:cloud' }, { autoTag: 1 }, { maxTags: 21 }, { unknown: true }]) assert.throws(() => validateConfig(patch));
  assert.equal(validateConfig({ ollamaURL: 'http://127.0.0.1:8081/' }).ollamaURL, 'http://127.0.0.1:8081');
});

test('automatic inference waits during a background mutation and resumes queued items once',async t=>{
 const f=fixture(t),item=f.add('paused.txt');f.ai.saveConfig({autoIndex:true});f.ai.imported({added:[item]},f.library);f.ai.autoPaused=true;
 await turn();assert.equal(f.calls.length,0);assert.equal(f.ai.autoQueue.size,1);
 f.ai.autoPaused=false;f.ai._drainAuto();await turn();await f.ai.jobPromise;
 assert.equal(f.calls.length,1);assert.equal(f.ai.autoQueue.size,0);assert.equal(f.ai.status().indexed,1);
});

test('resuming automatic inference discards trashed and permanently deleted queued items',t=>{
 const f=fixture(t),a=f.add('removed.txt'),b=f.add('trashed.txt');f.ai.saveConfig({autoIndex:true});f.ai.autoPaused=true;f.ai.imported({added:[a,b]},f.library);
 f.library.trashItems([a.id,b.id]);require('../src/permanent-delete.cjs').permanentlyDelete(f.library,[a.id],{dbFile:f.ai.dbFile});
 f.ai.autoPaused=false;f.ai._drainAuto();assert.equal(f.ai.autoQueue.size,0);assert.equal(f.calls.length,0);assert.equal(f.ai.busy(),false);
});
test('embedding outputs reject invalid, zero, infinite, and non-finite vectors', () => {
  assert.throws(() => normalizedVector([1, 2])); assert.throws(() => normalizedVector(Array(768).fill(0)));
  const invalid = vector(0); invalid[1] = Infinity; assert.throws(() => normalizedVector(invalid)); invalid[1] = NaN; assert.throws(() => normalizedVector(invalid));
  const result = normalizedVector(vector(2)); assert.equal(result[2], 1); assert.equal(dot(result, Buffer.from(result.buffer)), 1); assert.equal(dot(result, Buffer.alloc(8)), null);
});
test('structured tags deduplicate, limit length, and preserve existing vocabulary casing', () => {
  assert.deepEqual(parseTags('{"tags":[" Cat ","cat","blue","other"]}', { maxTags: 2 }), ['Cat', 'blue']);
  assert.deepEqual(parseTags('{"tags":["cat","unknown","BLUE"]}', { tagMode: 'existing' }, ['Cat', 'Blue']), ['Cat', 'Blue']);
  for (const content of ['{"tags":["x"],"other":1}', '{"tags":[42]}', '{"tags":[""]}', '```json\n{"tags":[]}\n```']) assert.throws(() => parseTags(content));
});
test('vision request uses the chosen model, bounded JSON schema, and preserves concurrent user tags and source bytes', async t => {
  const f = fixture(t), item = f.add('tag.png', ['원래 태그']), source = fs.readFileSync(path.join(f.root, 'tag.png'));
  let request;
  f.ai.fetcher = async (url, options) => { request = JSON.parse(options.body); assert.match(url, /127\.0\.0\.1.*api\/chat$/); f.library.updateItems([item.id], { tags: ['원래 태그', '사용자 추가'] }); return new Response(JSON.stringify({ done: true, message: { content: '{"tags":["사용자 추가","AI 태그"]}' } })); };
  const result = await job(f.ai, { action: 'tags', ids: [item.id] });
  assert.equal(result.failed, 0); assert.deepEqual(f.library.getItem(item.id).tags, ['원래 태그', '사용자 추가', 'AI 태그']);
  assert.equal(request.model, 'gemma4:e4b'); assert.equal(request.think, false); assert.equal(request.format.additionalProperties, false); assert.equal(request.messages[0].images.length, 1);
  assert.deepEqual(fs.readFileSync(path.join(f.root, 'tag.png')), source); assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(item.id)), source);
  f.library.undoMetadata(); assert.deepEqual(f.library.getItem(item.id).tags, ['원래 태그', '사용자 추가']);
});
test('existing-only mode discards unknown tags and unavailable images report failures while nonimages skip', async t => {
  const f = fixture(t), image = f.add('vocabulary.png', ['Keep']), text = f.add('text.txt');
  f.ai.saveConfig({ tagMode: 'existing' }); f.ai.fetcher = async () => new Response(JSON.stringify({ done: true, message: { content: '{"tags":["keep","Unknown"]}' } }));
  assert.equal((await job(f.ai, { action: 'tags', ids: [image.id, text.id] })).skipped, 1); assert.deepEqual(f.library.getItem(image.id).tags, ['Keep']);
  f.ai.prepareImage = async () => { throw new Error('unsupported image'); };
  const result = await job(f.ai, { action: 'tags', ids: [image.id] }); assert.equal(result.failed, 1); assert.match(result.errors[0].reason, /unsupported/);
});
test('vision response errors do not mutate tags', async t => {
  const f = fixture(t), item = f.add('invalid.png', ['Keep']);
  f.ai.fetcher = async () => new Response(JSON.stringify({ done: true, message: { content: 'not JSON' } }));
  assert.equal((await job(f.ai, { action: 'tags', ids: [item.id] })).failed, 1); assert.deepEqual(f.library.getItem(item.id).tags, ['Keep']);
});
test('persisted multimodal index skips unchanged work, identifies stale metadata, and excludes trash', async t => {
  const f = fixture(t), image = f.add('image.png'), text = f.add('document.txt');
  assert.equal((await job(f.ai, { action: 'index' })).completed, 2); assert.equal(f.calls.length, 3); assert.equal(f.ai.status().indexed, 2); assert.equal(f.ai.status().imageIndexed, 1);
  await job(f.ai, { action: 'index' }); assert.equal(f.calls.length, 3);
  f.ai.close(); const reopened = f.open(); assert.equal(reopened.status().indexed, 2);
  const images = await reopened.search({ query: 'image', mode: 'image' }); assert.deepEqual(images.results.map(entry => entry.item.id), [image.id]);
  f.library.updateItems([image.id], { notes: 'updated description' }); assert.equal(reopened.status().stale, 1);
  const stale = await reopened.search({ query: 'image' }); assert.deepEqual(stale.results.map(entry => entry.item.id), [text.id]); assert.equal(stale.stale, 1);
  await job(reopened, { action: 'index', ids: [image.id] }); assert.equal(reopened.status().stale, 0);
  f.library.trashItems([text.id]); assert.equal((await reopened.search({ query: 'document', mode: 'text' })).results.length, 1);
});
test('an unreadable image keeps a searchable text index and reports the image limitation', async t => {
  const f = fixture(t, { prepareImage: async () => { throw new Error('Cannot decode SVG'); } }), item = f.add('shape.svg');
  const result = await job(f.ai, { action: 'index', ids: [item.id] }); assert.equal(result.completed, 1); assert.equal(result.warnings, 1); assert.equal(f.ai.status().imageIndexed, 0);
  assert.equal((await f.ai.search({ query: 'shape', mode: 'text' })).results[0].item.id, item.id); assert.equal((await f.ai.search({ query: 'shape', mode: 'image' })).results.length, 0);
});
test('index signatures prevent committing vectors for metadata edited during inference', async t => {
  const f = fixture(t), item = f.add('race.txt');
  f.worker.encode = async () => { f.library.updateItems([item.id], { notes: 'edited' }); return vector(0); };
  const result = await job(f.ai, { action: 'index', ids: [item.id] }); assert.equal(result.failed, 1); assert.match(result.errors[0].reason, /changed while indexing/); assert.equal(f.ai.status().indexed, 0);
});
test('index is isolated by library identity and model file fingerprint', async t => {
  const f = fixture(t), first = f.add('one.txt'); await job(f.ai, { action: 'index', ids: [first.id] });
  const other = f.otherLibrary(); f.active(other); const second = f.add('two.txt'); assert.equal(f.ai.status().indexed, 0); assert.equal((await f.ai.search({ query: 'one' })).results.length, 0);
  await job(f.ai, { action: 'index', ids: [second.id] }); assert.equal(f.ai.status().indexed, 1); f.active(f.library); assert.equal(f.ai.status().indexed, 1);
  const model = path.join(f.root, 'model'); fs.mkdirSync(model); fs.writeFileSync(path.join(model, 'config.json'), '{}'); f.ai.saveConfig({ modelPath: model }); const key = f.ai.modelKey();
  fs.writeFileSync(path.join(model, 'config.json'), '{"changed":true}'); assert.notEqual(f.ai.modelKey(), key); assert.equal(f.ai.status().indexed, 0);
});
test('search ranks the image vector independently from metadata and caps results', async t => {
  const f = fixture(t), image = f.add('first.png'), text = f.add('second.txt'); await job(f.ai, { action: 'index' });
  f.worker.encode = async () => vector(1);
  const ranked = await f.ai.search({ query: 'shape', mode: 'combined', limit: 1 }); assert.equal(ranked.results.length, 1); assert.equal(ranked.results[0].item.id, image.id); assert.equal(ranked.results[0].matched, 'image'); assert.equal(ranked.results[0].score, 1);
  assert.equal((await f.ai.search({ itemId: image.id })).results.some(entry => entry.item.id === image.id), false); assert.ok(fs.readdirSync(path.join(f.ai.root, 'inputs')).length === 0);
  assert.ok(text);
});
test('cancel during vision inference prevents any late tag mutation and keeps current operation exclusive', async t => {
  const f = fixture(t), item = f.add('cancel.png', ['Keep']); let resolve;
  f.ai.fetcher = async () => new Promise(done => resolve = done);
  f.ai.startJob({ action: 'tags', ids: [item.id] }); while (!resolve) await turn();
  assert.throws(() => f.ai.startJob({ action: 'index' }), /running/); assert.throws(() => f.ai.saveConfig({ maxTags: 5 }), /Stop/); await assert.rejects(f.ai.search({ query: 'x' }), /current/);
  f.ai.cancel(); resolve(new Response(JSON.stringify({ done: true, message: { content: '{"tags":["Late"]}' } }))); await f.ai.jobPromise;
  assert.equal(f.ai.status().job.status, 'cancelled'); assert.deepEqual(f.library.getItem(item.id).tags, ['Keep']);
});
test('changing the library mid-job cannot write tags into either library', async t => {
  const f = fixture(t), item = f.add('switch.png', ['Keep']); const other = f.otherLibrary();
  f.ai.fetcher = async () => { f.active(other); return new Response(JSON.stringify({ done: true, message: { content: '{"tags":["Wrong"]}' } })); };
  const result = await job(f.ai, { action: 'tags', ids: [item.id] }); assert.equal(result.failed, 1); assert.deepEqual(f.library.getItem(item.id).tags, ['Keep']); assert.equal(other.state.items.length, 0);
});
test('opted-in imports run tagging and indexing once, and defaults enqueue nothing', async t => {
  const f = fixture(t), item = f.add('automatic.png'); f.ai.imported({ added: [item] }, f.library); await turn(); assert.equal(f.ai.job, null);
  f.ai.saveConfig({ autoTag: true, autoIndex: true }); f.ai.imported({ added: [item] }, f.library); await turn(); await f.ai.jobPromise;
  assert.equal(f.ai.status().job.action, 'tags-index'); assert.deepEqual(f.library.getItem(item.id).tags, ['AI 태그']); assert.equal(f.ai.status().indexed, 1);
  const text = f.add('automatic-text.txt'); const result = await job(f.ai, { action: 'tags-index', ids: [text.id] }); assert.equal(result.completed, 1); assert.equal(result.skipped, 0); assert.equal(result.failed, 0);
});
test('local provider check validates capabilities and refuses remote models', async t => {
  const f = fixture(t); f.ai.fetcher = async () => new Response(JSON.stringify({ capabilities: ['completion'] })); await assert.rejects(f.ai.checkConnection(), /image input/);
  f.ai.fetcher = async () => new Response(JSON.stringify({ capabilities: ['vision'], remote_host: 'cloud.example' })); await assert.rejects(f.ai.checkConnection(), /locally downloaded/);
});
test('model transport rejects oversized, malformed, and HTTP error responses', async () => {
  await assert.rejects(requestJSON('http://127.0.0.1', {}, async () => new Response('x'.repeat(1024 * 1024 + 1))), /exceeds/);
  await assert.rejects(requestJSON('http://127.0.0.1', {}, async () => new Response('not JSON')), /Invalid model JSON/);
  await assert.rejects(requestJSON('http://127.0.0.1', {}, async () => new Response('{"error":"model missing"}', { status: 404 })), /model missing/);
});
