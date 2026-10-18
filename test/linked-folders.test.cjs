'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const sharp = require('sharp');
sharp.cache({ files: 0 });
const { Library } = require('../src/store.cjs');
const linked = require('../src/linked-folders.cjs'), metadata = require('../src/file-metadata.cjs');
const { itemSignature } = require('../src/asset-signature.cjs');
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function fixture(t) {
  const base = path.resolve(__dirname, '../work/test-fixtures'); fs.mkdirSync(base, { recursive: true });
  const root = fs.mkdtempSync(path.join(base, 'nest-linked-')), source = path.join(root, 'source'), data = path.join(root, 'data');
  fs.mkdirSync(source); fs.mkdirSync(data); const library = new Library(path.join(data, 'library'));
  const f = { root, source, data, library, async image(relative, color = '#b24c83') {
    const file = path.join(source, relative); fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).withExif({ IFD0: { Make: 'Nest fixture camera' }, IFD2: { DateTimeOriginal: '2020:01:02 03:04:05' } }).toFile(file); return file;
  }, async connect() { const result = linked.connect(library, source); await linked.sync(library, { settleMs: 0 }); return result.rootId; } };
  t.after(async () => { await metadata.close(); library.close(); assert.ok(path.resolve(root).startsWith(base + path.sep + 'nest-linked-')); fs.rmSync(root, { recursive: true, force: true }); });
  return f;
}
test('linked folders preserve hierarchy and identical files at different paths without copying any originals', async t => {
  const f = await fixture(t), first = await f.image('a.jpg'), second = await f.image('nested/b.png'); fs.copyFileSync(first, path.join(f.source, 'copy.jpg'));
  const before = [digest(first), digest(second)]; await f.connect();
  const items = f.library.query(); assert.equal(items.length, 3); assert.equal(fs.readdirSync(f.library.files).length, 0);
  assert.equal(f.library.resolveItemFile(items.find(item => item.originalName === 'a.jpg').id), first);
  assert.deepEqual([digest(first), digest(second)], before); assert.ok(f.library.catalog().folders.some(folder => folder.name === 'nested'));
  assert.equal(f.library.catalog().linkedFolders.length, 1);
  assert.throws(() => linked.connect(f.library, path.join(f.source, 'nested')), /겹칩니다/);
});
for (const extension of ['jpg', 'png', 'webp', 'tiff']) test(`${extension}: original metadata round trips Korean tags, rating and notes, preserves pixels and EXIF, and creates no sidecar`, async t => {
  const f = await fixture(t), file = await f.image('photo.' + extension), before = await sharp(file).raw().toBuffer();
  const {ExifTool}=require('exiftool-vendored'),exiftool=new ExifTool({maxProcs:1});
  try{await exiftool.write(file,{'IFD0:Make':'Nest fixture camera','ExifIFD:DateTimeOriginal':'2020:01:02 03:04:05'},{writeArgs:['-overwrite_original']});}finally{await exiftool.end();}
  await f.connect();
  const item = f.library.query()[0], beforeContent = item.contentHash;
  f.library.updateItems([item.id], { tags: ['고양이', '테스트 & <사진>'], rating: 4, notes: '한글 설명\n두 번째 줄' });
  assert.equal(f.library.getItem(item.id).source.metadata.state, 'pending');
  const editedSignature = itemSignature(f.library.getItem(item.id));
  const flushed = await linked.sync(f.library, { settleMs: 0 }); assert.equal(flushed.metadataSaved, 1, JSON.stringify(f.library.getItem(item.id).source.metadata));
  const stored = await metadata.read(file); assert.deepEqual(stored.tags, ['고양이', '테스트 & <사진>']); assert.equal(stored.rating, 4); assert.equal(stored.notes, '한글 설명\n두 번째 줄');
  assert.deepEqual(await sharp(file).raw().toBuffer(), before);
  const reader=new ExifTool({maxProcs:1});try{const exif=await reader.readRaw(file,{readArgs:['-Make','-DateTimeOriginal']});assert.equal(exif.Make,'Nest fixture camera');assert.equal(exif.DateTimeOriginal,'2020:01:02 03:04:05');}finally{await reader.end();}
  assert.equal(f.library.getItem(item.id).contentHash, beforeContent); assert.equal(itemSignature(f.library.getItem(item.id)), editedSignature);
  assert.equal(f.library.getItem(item.id).source.metadata.state, 'saved'); assert.deepEqual(fs.readdirSync(f.source), ['photo.' + extension]);
  f.library.updateItems([item.id], { tags: [], rating: 0, notes: '' }); await linked.sync(f.library, { settleMs: 0 });
  const cleared = await metadata.read(file); assert.deepEqual(cleared.tags, []); assert.equal(cleared.rating, 0); assert.equal(cleared.notes, '');
});
test('stability delay postpones changing files and later discovers additions, moves and reappearing files without losing metadata', async t => {
  const f = await fixture(t), first = await f.image('first.png'); linked.connect(f.library, f.source);
  await linked.sync(f.library, { settleMs: 10000 }); assert.equal(f.library.count(), 0);
  await linked.sync(f.library, { settleMs: 0 }); const item = f.library.query()[0];
  f.library.updateItems([item.id], { tags: ['유지'], rating: 3 }); await linked.sync(f.library, { settleMs: 0 });
  const moved = path.join(f.source, 'renamed.png'); fs.renameSync(first, moved); await linked.sync(f.library, { settleMs: 0 });
  assert.equal(f.library.count(), 1); assert.equal(f.library.getItem(item.id).source.relativePath, 'renamed.png'); assert.deepEqual(f.library.getItem(item.id).tags, ['유지']);
  await f.image('new.png', '#0f4567'); await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.count(), 2);
  const holding = path.join(f.root, 'holding.png'); fs.renameSync(moved, holding); await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.getItem(item.id).source.missing, true);
  fs.renameSync(holding, moved); await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.getItem(item.id).source.missing, false); assert.equal(f.library.getItem(item.id).rating, 3);
});
test('offline roots keep records and metadata; explicit relinking restores access', async t => {
  const f = await fixture(t), file = await f.image('a.jpg'), id = await f.connect(), item = f.library.query()[0];
  const moved = path.join(f.root, 'moved-source'); fs.renameSync(f.source, moved); await linked.sync(f.library, { settleMs: 0 });
  assert.equal(f.library.meta.linkedFolders[0].status, 'offline'); assert.equal(f.library.count(), 1); assert.throws(() => f.library.resolveItemFile(item.id));
  linked.relink(f.library, id, moved); await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.resolveItemFile(item.id), path.join(moved, path.basename(file)));
});
test('trash, permanent removal and disconnect never delete or edit linked originals, and excluded paths stay excluded', async t => {
  const f = await fixture(t), file = await f.image('a.png'), rootId = await f.connect(), item = f.library.query()[0], before = digest(file);
  f.library.trashItems([item.id]); assert.equal(digest(file), before);
  require('../src/permanent-delete.cjs').permanentlyDelete(f.library, [item.id], { dbFile: path.join(f.root, 'vectors.sqlite') });
  await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.count(), 0); assert.equal(digest(file), before);
  await f.image('b.png'); await linked.sync(f.library, { settleMs: 0 });
  linked.disconnect(f.library, rootId, path.join(f.root, 'vectors.sqlite')); assert.equal(f.library.count(), 0); assert.ok(fs.existsSync(file)); assert.equal(f.library.meta.linkedFolders.length, 0);
});
test('failed writes and concurrent external changes preserve source bytes and app edits until explicit retry', async t => {
  const f = await fixture(t), file = await f.image('a.png'); await f.connect(); const item = f.library.query()[0];
  f.library.updateItems([item.id], { tags: ['アプリ', '앱 정보'] });
  const originalWrite = metadata.writeCopy; metadata.writeCopy = async () => { throw Error('injected read-only failure'); };
  try { const before = digest(file); await linked.sync(f.library, { settleMs: 0 }); assert.equal(digest(file), before); assert.equal(f.library.getItem(item.id).source.metadata.state, 'error'); }
  finally { metadata.writeCopy = originalWrite; }
  await linked.retryMetadata(f.library, [item.id]); fs.appendFileSync(file, 'external change'); const external = digest(file);
  await linked.sync(f.library, { settleMs: 0 }); assert.equal(digest(file), external); assert.deepEqual(f.library.getItem(item.id).tags, ['アプリ', '앱 정보']); assert.equal(f.library.getItem(item.id).source.metadata.state, 'conflict');
  await linked.retryMetadata(f.library, [item.id]); await linked.sync(f.library, { settleMs: 0 }); assert.equal(f.library.getItem(item.id).source.metadata.state, 'saved');
});
test('unsupported image metadata stays in the app, original path escapes and library overlap are rejected', async t => {
  const f = await fixture(t); const file = path.join(f.source, 'a.svg'); fs.writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'); await f.connect();
  const before = digest(file), item = f.library.query()[0]; f.library.updateItems([item.id], { tags: ['DB만'] }); await linked.sync(f.library, { settleMs: 0 });
  assert.equal(f.library.getItem(item.id).source.metadata.state, 'unsupported'); assert.equal(digest(file), before);
  fs.appendFileSync(file,'\n');await linked.sync(f.library,{settleMs:0});assert.deepEqual(f.library.getItem(item.id).tags,['DB만']);
  assert.throws(() => linked.connect(f.library, f.root), /겹치는/);
  const { relativePath } = require('../src/linked-paths.cjs'); for (const value of ['../a.png', 'a/../b.png', 'C:/a.png', '/a.png', 'a\\b.png']) assert.throws(() => relativePath(value));
});
test('backup stores connected catalog without originals and restore pauses source writes', async t => {
  const f = await fixture(t), file = await f.image('a.jpg'); await f.connect(); const item = f.library.query()[0];
  f.library.updateItems([item.id], { tags: ['backup'] }); const before = digest(file);
  const { BackupManager } = require('../src/backup.cjs'), manager = new BackupManager(f.data), backup = manager.create(f.library), restored = manager.restore(backup.id);
  try { assert.equal(backup.fileCount, 0); assert.equal(restored.meta.linkedFolders[0].enabled, false); await linked.sync(restored, { settleMs: 0 }); assert.equal(digest(file), before); assert.deepEqual(restored.query()[0].tags, ['backup']); }
  finally { restored.close(); }
});
test('linked originals work with image/text embeddings and worker vector search; metadata writes alone keep valid vectors', async t => {
  const f=await fixture(t),file=await f.image('embedding.png');await f.connect();const item=f.library.query()[0];
  const {AIService}=require('../src/ai.cjs'),{WorkerPool}=require('../src/worker-pool.cjs'),pool=new WorkerPool({size:1});
  const vector=()=>{const values=Array(768).fill(0);values[0]=1;return values;},seen=[];
  const worker={info:null,async encode(kind,value){seen.push(kind);return vector();},stop(){}};
  const ai=new AIService(f.data,()=>f.library,{workerFactory:()=>worker,prepareImage:async(current,source)=>{assert.equal(source,file);return sharp(source).png().toBuffer();},searcher:payload=>pool.run('vectorSearch',payload)});
  try{
    ai.startJob({action:'index',ids:[item.id]});await ai.jobPromise;assert.equal(ai.status().job.failed,0);assert.ok(seen.includes('image'));assert.ok(seen.includes('document'));
    assert.equal((await ai.search({query:'fixture',mode:'image'})).results[0].item.id,item.id);
    f.library.updateItems([item.id],{tags:['임베딩 보존'],notes:'원본 연결 검색'});
    ai.startJob({action:'index',ids:[item.id]});await ai.jobPromise;const count=seen.length;
    await linked.sync(f.library,{settleMs:0});
    ai.startJob({action:'index',ids:[item.id]});await ai.jobPromise;assert.equal(seen.length,count);
    const found=await ai.search({query:'원본 연결 검색',mode:'combined'});assert.equal(found.results[0].item.id,item.id);assert.equal(found.stale,0);
    f.library.undoMetadata();await linked.sync(f.library,{settleMs:0});assert.deepEqual((await metadata.read(file)).tags,[]);
  }finally{ai.close();await pool.close();}
});
test('large folders advance in bounded batches and retain source folder memberships',async t=>{
  const f=await fixture(t);for(let index=0;index<125;index++)fs.writeFileSync(path.join(f.source,'file-'+index+'.txt'),'fixture '+index);
  await f.connect();assert.equal(f.library.count(),100);assert.equal(f.library.meta.linkedFolders[0].status,'scanning');await linked.sync(f.library,{settleMs:0});assert.equal(f.library.count(),125);
  const item=f.library.query()[0];f.library.updateItems([item.id],{folderIds:[]});assert.ok(f.library.getItem(item.id).folderIds.includes(item.source.folderId));
});
test('backup and restart preserve exclusions so removed source paths are not resurrected on reconnect',async t=>{
  const f=await fixture(t),file=await f.image('removed.png'),rootId=await f.connect(),item=f.library.query()[0];f.library.trashItems([item.id]);require('../src/permanent-delete.cjs').permanentlyDelete(f.library,[item.id],{dbFile:path.join(f.root,'vectors.sqlite')});
  const {BackupManager}=require('../src/backup.cjs'),manager=new BackupManager(f.data),backup=manager.create(f.library),restored=manager.restore(backup.id);
  try{linked.relink(restored,rootId,f.source);await linked.sync(restored,{settleMs:0});assert.equal(restored.count(),0);assert.ok(fs.existsSync(file));}finally{restored.close();}
});
test('an original edited during metadata output is preserved and temporary output is removed',async t=>{
  const f=await fixture(t),file=await f.image('conflict.jpg');await f.connect();const item=f.library.query()[0];f.library.updateItems([item.id],{notes:'앱 메모'});
  const originalWrite=metadata.writeCopy;let external;metadata.writeCopy=async(...args)=>{await originalWrite(...args);fs.appendFileSync(file,'changed during write');external=digest(file);};
  try{await linked.sync(f.library,{settleMs:0});assert.equal(digest(file),external);assert.equal(f.library.getItem(item.id).notes,'앱 메모');assert.deepEqual(fs.readdirSync(f.source),['conflict.jpg']);}finally{metadata.writeCopy=originalWrite;}
});
