'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../browser-extension/shared.js');
const root = path.join(__dirname, '..', 'browser-extension');
const TOKEN = 'a'.repeat(64);
const PNG = 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]).toString('base64');
const copy = value => JSON.parse(JSON.stringify(value));

function mock() {
  const state = {
    storage: { nestConnection: { baseURL: Core.DEFAULT_BASE_URL, token: TOKEN } }, requests: [], badges: [], listeners: {}, menus: [], logs: [],
    tab: { id: 7, active: true, windowId: 3, url: 'https://example.test/private', title: '현재 페이지' }, captures: 0, storageAccess: []
  };
  const event = name => ({ addListener: listener => { state.listeners[name] = listener; } });
  const chrome = {
    runtime: { id: 'a'.repeat(32), getURL: file => `chrome-extension://${'a'.repeat(32)}/${file}`, onMessage: event('message'), onInstalled: event('installed'), lastError: undefined, openOptionsPage: async () => { state.optionsOpened = true; },
      sendMessage: message => new Promise((resolve, reject) => {
        if (!state.listeners.message?.(message, { id: chrome.runtime.id, url: chrome.runtime.getURL('popup.html') }, resolve)) reject(new Error('No message handler'));
      })
    },
    storage: { local: {
      get: async keys => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(key => Object.hasOwn(state.storage, key)).map(key => [key, copy(state.storage[key])])),
      set: async values => { Object.assign(state.storage, copy(values)); }, remove: async keys => { for (const key of Array.isArray(keys) ? keys : [keys]) delete state.storage[key]; },
      setAccessLevel: async options => { state.storageAccess.push(options.accessLevel); }
    } },
    tabs: { get: async () => copy(state.tab), query: async () => copy([state.tab]), captureVisibleTab: async (windowId, options) => {
      state.captures++; state.captureArguments = copy({ windowId, options }); if (state.afterCapture) state.afterCapture(); return PNG;
    } },
    action: { setBadgeText: async value => { state.badges.push(copy(value)); }, setBadgeBackgroundColor: async () => {} },
    contextMenus: { removeAll: async () => { state.menus = []; }, create: (properties, callback) => { state.menus.push(copy(properties)); callback(); return properties.id; }, onClicked: event('context') }
  };
  const fetch = async (url, options) => {
    state.requests.push({ url, options });
    if (state.fetchHandler) return state.fetchHandler(url, options);
    const response = url.endsWith('/api/capture/jobs') ? (options.method==='GET'?{jobs:[],processing:{}}:{id:'11111111-1111-1111-1111-111111111111',state:'queued'}) : url.endsWith('/api/status') ? { application: 'Nest Library', version: 1, itemCount: 2, videoCapture: true } : url.endsWith('/api/folders') ? [{ id: 'folder-1', name: 'References', parentId: null }] : { added: [{ id: 'item-1' }], duplicates: [], skipped: [] };
    return { ok: true, status: 200, json: async () => copy(response) };
  };
  return { state, chrome, fetch };
}

function scriptContext(f, document) {
  const context = vm.createContext({ crypto:require('node:crypto').webcrypto,window:{close(){},addEventListener(){}},setInterval:()=>1,clearInterval(){}, chrome: f.chrome, fetch: f.fetch, URL, TextEncoder, AbortController, setTimeout, clearTimeout, document, console: {
    log: (...values) => f.state.logs.push(values), error: (...values) => f.state.logs.push(values), warn: (...values) => f.state.logs.push(values)
  } });
  const run = name => vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), context, { filename: name });
  context.importScripts = run; run('shared.js');
  return { context, run };
}

function dom(html) {
  const nodes = {}, listeners = {};
  const element = attributes => {
    const events = {};
    const node = { value: '', textContent: '', className: '', disabled: false, children: [], dataset: {}, addEventListener: (event, handler) => { events[event] = handler; }, appendChild: child => { node.children.push(child); }, append: (...children) => { node.children.push(...children); }, replaceChildren: (...children) => { node.children=children; }, fire: event => events[event]?.({ preventDefault() {} }) };
    const value = attributes.match(/\bvalue="([^"]*)"/)?.[1]; if (value) node.value = value;
    const mode = attributes.match(/\bdata-mode="([^"]*)"/)?.[1]; if (mode) node.dataset.mode = mode;
    if (/\bdisabled\b/.test(attributes)) node.disabled = true;
    Object.defineProperty(node, 'innerHTML', { set() { throw new Error('HTML string injection is forbidden'); } });
    return node;
  };
  for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) nodes[match[1]] = element(match[0]);
  return { nodes, getElementById: id => nodes[id], addEventListener: (event, handler) => { listeners[event] = handler; }, createElement: () => element(''), start: () => listeners.DOMContentLoaded() };
}

async function waitFor(predicate) {
  for (let index = 0; index < 100; index++) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 1)); }
  throw new Error('Mock action did not complete');
}

test('MV3 package restricts permissions, uses local scripts, and all JavaScript parses', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'contextMenus', 'storage', 'scripting'].sort());
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1/*']);
  assert.equal(manifest.content_scripts, undefined); assert.equal(manifest.externally_connectable, undefined);
  assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/);
  assert.match(manifest.content_security_policy.extension_pages, /connect-src http:\/\/127\.0\.0\.1:\*/);
  for (const file of fs.readdirSync(root).filter(file => file.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(root, file), 'utf8'); new vm.Script(source, { filename: file });
    assert.doesNotMatch(source, /\.insertCSS\(|\.storage\.sync|console\.(?:log|error|warn)\(/);
  }
  for (const file of [manifest.background.service_worker, manifest.action.default_popup, manifest.options_ui.page]) assert.equal(fs.existsSync(path.join(root, file)), true);
  for (const page of ['popup.html', 'options.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8'); assert.doesNotMatch(html, /\bon(?:click|submit|load)=/);
    for (const match of html.matchAll(/<script[^>]+src="([^"]+)"/g)) assert.equal(fs.existsSync(path.join(root, match[1])), true);
  }
});

test('connection inputs reject remote hosts, alternate loopback representations, credentials, and paths', async () => {
  for (const url of ['https://127.0.0.1:41597', 'http://localhost:41597', 'http://127.0.0.2:41597', 'http://[::1]:41597', 'http://2130706433:41597', 'http://0x7f000001:41597', 'http://127.0.0.1.example.test', 'http://127.0.0.1:0', 'http://127.0.0.1:65536', 'http://user@127.0.0.1:41597', 'http://127.0.0.1:41597/api', 'http://127.0.0.1:41597?token=secret', 'http://127.0.0.1:41597#fragment']) assert.throws(() => Core.checkedBaseURL(url));
  assert.equal(Core.checkedBaseURL(' http://127.0.0.1:41597/ '), Core.DEFAULT_BASE_URL);
  const f = mock(), client = Core.createClient(f.chrome, f.fetch), before = copy(f.state.storage);
  await assert.rejects(() => client.saveConnection('https://remote.test', TOKEN)); assert.deepEqual(f.state.storage, before); assert.equal(f.state.requests.length, 0);
  for (const token of ['', 'Bearer abc', 'abc\r\nHeader: value', 'x'.repeat(513)]) assert.throws(() => Core.checkedToken(token));
  await client.saveConnection(Core.DEFAULT_BASE_URL, TOKEN); assert.equal(f.state.storage.nestConnection.token, TOKEN);
  assert.deepEqual(f.state.storageAccess, ['TRUSTED_CONTEXTS']);
});

test('capture sends only a loopback Bearer request after checking API identity', async () => {
  const f = mock(), client = Core.createClient(f.chrome, f.fetch);
  const result = await client.capture({ mode: 'bookmark', url: 'https://example.test/page', title: 'Reference', tags: [' Art ', 'art'], folderId: 'folder-1' });
  assert.equal(result.status, 'saved'); assert.equal(f.state.requests.length, 2);
  assert.equal(f.state.requests[0].url, `${Core.DEFAULT_BASE_URL}/api/status`);
  const request = f.state.requests[1]; assert.equal(request.url, `${Core.DEFAULT_BASE_URL}/api/capture`); assert.equal(request.options.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(request.options.credentials, 'omit'); assert.equal(request.options.redirect, 'error'); assert.equal(request.options.referrerPolicy, 'no-referrer');
  assert.deepEqual(JSON.parse(request.options.body), { mode: 'bookmark', url: 'https://example.test/page', title: 'Reference', tags: ['Art'], folderId: 'folder-1' });
  assert.equal(request.options.body.includes(TOKEN), false); assert.deepEqual(f.state.logs, []);
  f.state.requests = []; f.state.fetchHandler = async () => ({ ok: true, status: 200, json: async () => ({ application: 'Eagle', version: 1 }) });
  await assert.rejects(() => client.capture({ mode: 'bookmark', url: 'https://example.test' }), /API v1/); assert.equal(f.state.requests.length, 1);
});

test('bad target schemes, malformed PNG, oversized images, tags, and folder paths do not reach the server', async () => {
  const f = mock(), client = Core.createClient(f.chrome, f.fetch);
  for (const url of ['file:///C:/secret.txt', 'chrome://settings', 'data:text/html,hello', 'javascript:alert(1)', 'https://user:password@example.test/', 'https://example.test/with space']) await assert.rejects(() => client.capture({ mode: 'bookmark', url }));
  assert.throws(() => Core.checkedFolder('../folder')); assert.throws(() => Core.checkedTags(['x'.repeat(129)]));
  assert.throws(() => Core.checkedPNG('data:image/jpeg;base64,/9j/')); assert.throws(() => Core.checkedPNG(PNG + '!'));
  for (const missing of [undefined, null, '', {}]) assert.throws(() => Core.checkedPNG(missing), error => /이미지 데이터/.test(error.message) && !/20 MiB/.test(error.message));
  const bytes = Buffer.alloc(Core.MAX_IMAGE_BYTES + 1); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  assert.throws(() => Core.checkedPNG('data:image/png;base64,' + bytes.toString('base64')), /20 MiB/);
  assert.equal(Core.capturePayload({ mode: 'image', url: 'https://example.test', imageData: PNG }).imageData, PNG);
  assert.equal(f.state.requests.length, 0);
});

test('authorization errors and skipped imports are reported honestly and error text redacts tokens', async () => {
  const f = mock(), client = Core.createClient(f.chrome, f.fetch);
  f.state.fetchHandler = async () => ({ ok: false, status: 401, json: async () => null });
  await assert.rejects(() => client.status(), /토큰/);
  f.state.fetchHandler = async () => ({ ok: false, status: 400, json: async () => ({ error: `Bad request ${TOKEN}` }) });
  try { await client.status(); assert.fail('must reject'); } catch (error) { assert.equal(error.message.includes(TOKEN), false); assert.match(error.message, /비공개/); }
  assert.equal(Core.resultMessage({ added: [], duplicates: [{ existingId: 'one' }] }).status, 'duplicate');
  assert.throws(() => Core.resultMessage({ added: [], skipped: [{ reason: 'Unsupported file' }] }), /가져오지/);
  assert.deepEqual(f.state.logs, []);
});

test('worker turns the current visible screenshot into PNG upload and leaves browser state untouched', async () => {
  const f = mock(), runtime = scriptContext(f); runtime.run('worker.js');
  const before = copy(f.state.tab);
  const response = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'visible', tabId: 7, tags: ['Login screen'], folderId: null });
  assert.equal(response.ok, true); assert.equal(f.state.captures, 1); assert.deepEqual(f.state.captureArguments, { windowId: 3, options: { format: 'png' } });
  const body = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(body.mode, 'image'); assert.equal(body.imageData, PNG); assert.equal(body.url, before.url); assert.equal(body.title, before.title);
  assert.deepEqual(f.state.tab, before); assert.equal(JSON.stringify(f.state.storage.nestLastResult).includes(TOKEN), false);
  assert.equal(JSON.stringify(f.state.storage.nestLastResult).includes(PNG), false);
  f.state.requests = [];
  const full = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'screenshot', tabId: 7, tags: [], folderId: null });
  assert.equal(full.ok, true); assert.equal(f.state.captures, 1);
  const wholeBody = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(wholeBody.mode, 'screenshot'); assert.equal(wholeBody.imageData, undefined); assert.equal(wholeBody.cookies, undefined);
});

test('worker refuses foreign page messages and discards a capture if the active tab changed', async () => {
  const f = mock(), runtime = scriptContext(f); runtime.run('worker.js');
  assert.equal(f.state.listeners.message({ action: 'collect', mode: 'bookmark', tabId: 7 }, { id: 'b'.repeat(32), url: 'https://example.test' }, () => assert.fail('foreign response')), false);
  assert.equal(f.state.listeners.message({ action: 'collect' }, { id: f.chrome.runtime.id, url: 'https://example.test' }, () => assert.fail('page response')), false);
  assert.equal(f.state.requests.length, 0);
  f.state.afterCapture = () => { f.state.tab.id = 8; f.state.tab.url = 'https://another.test'; };
  const result = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'visible', tabId: 7 });
  assert.equal(result.ok, false); assert.match(result.message, /탭.*바뀌/); assert.equal(f.state.requests.length, 0);
});

test('badge failure after a successful import does not report the import as failed', async () => {
  const f = mock(), runtime = scriptContext(f); runtime.run('worker.js');
  f.chrome.action.setBadgeBackgroundColor = async () => { throw new Error('Tab already closed'); };
  const response = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'bookmark', tabId: 7 });
  assert.equal(response.ok, true); assert.equal(response.status, 'queued'); assert.equal(f.state.storage.nestLastResult.ok, true);
});

test('context menus register only web targets and route image, link and video collection correctly', async () => {
  const f = mock(), runtime = scriptContext(f); runtime.run('worker.js');
  f.state.listeners.installed(); await waitFor(() => f.state.menus.length === 3);
  assert.deepEqual(f.state.menus.map(menu => menu.id), ['nest-image', 'nest-link', 'nest-video']);
  assert.deepEqual(f.state.menus[0].contexts, ['image']); assert.deepEqual(f.state.menus[0].targetUrlPatterns, ['http://*/*', 'https://*/*']);
  f.state.storage.nestCaptureDefaults = { tags: ['References'], folderId: 'folder-1' };
  f.state.listeners.context({ menuItemId: 'nest-image', srcUrl: 'https://images.test/photo.png' }, f.state.tab);
  await waitFor(() => f.state.badges.some(badge => badge.text === 'OK'));
  const image = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(image.mode, 'download'); assert.equal(image.url, 'https://images.test/photo.png'); assert.deepEqual(image.tags, ['References']); assert.equal(image.folderId, 'folder-1');
  f.state.requests = []; f.state.badges = [];
  f.state.listeners.context({ menuItemId: 'nest-link', linkUrl: 'https://linked.test/article' }, f.state.tab);
  await waitFor(() => f.state.badges.some(badge => badge.text === 'OK'));
  const bookmark = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(bookmark.mode, 'bookmark'); assert.equal(bookmark.url, 'https://linked.test/article'); assert.equal(bookmark.title, 'linked.test');
  assert.deepEqual(f.state.menus[2].contexts, ['video']);
  f.state.requests = []; f.state.badges = [];
  f.state.listeners.context({ menuItemId: 'nest-video', srcUrl: 'https://cdn.test/clip.webm' }, f.state.tab);
  await waitFor(() => f.state.badges.some(badge => badge.text === 'OK'));
  const video = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(video.mode, 'video'); assert.equal(video.url, 'https://cdn.test/clip.webm'); assert.equal(video.sourcePageUrl, f.state.tab.url);
  assert.deepEqual(video.tags, ['References']); assert.equal(video.folderId, 'folder-1');
  f.state.requests = []; f.state.badges = [];
  f.state.listeners.context({ menuItemId: 'nest-image', srcUrl: 'blob:https://images.test/not-a-download' }, f.state.tab);
  await waitFor(() => f.state.badges.some(badge => badge.text === '!')); assert.equal(f.state.requests.length, 0);
});

test('video collection tells users with an older app that they need to update', async () => {
  const f = mock(), client = Core.createClient(f.chrome, f.fetch);
  f.state.fetchHandler = async () => ({ ok: true, status: 200, json: async () => ({ application: 'Nest Library', version: 1 }) });
  await assert.rejects(() => client.enqueue({ mode: 'video', url: 'https://cdn.test/clip' }), /0\.10\.0/);
  assert.equal(f.state.requests.length, 1);
  f.state.fetchHandler = async () => ({ ok: true, status: 200, json: async () => ({ application: 'Nest Library', version: 1, videoCapture: true }) });
  await assert.rejects(() => client.enqueue({ mode: 'video', url: 'https://x.com/user/status/12345/video/1' }), /0\.10\.1/);
  assert.equal(f.state.requests.length, 2);
});

test('the video picker offers the current X permalink even when the player has a blob source', () => {
  const f = mock();
  const runtime = scriptContext(f, {querySelectorAll: selector => selector==='video' ? [{
    title: '', poster: '', getAttribute: name => name==='src' ? 'blob:https://x.com/41' : null,
    currentSrc: 'blob:https://x.com/41', querySelectorAll: () => []
  }] : []});
  runtime.context.location = new URL('https://x.com/user/status/12345/video/1');
  runtime.run('page-tools.js');
  const candidates = copy(runtime.context.window.__nestCollector.discoverVideos());
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].url, 'https://x.com/user/status/12345/video/1');
});

test('image picker falls back to original downloads for page errors and missing or malformed PNG results', async () => {
  for (const failure of ['cors', 'missing', 'malformed', 'transport']) {
    const f = mock(), runtime = scriptContext(f), candidates = [{ id: '0', url: 'https://cdn.test/emoticon', title: '210 image', width: 210, height: 210 }];
    runtime.context.window.__nestCollector = {
      discover: () => candidates, pickImages: () => ({ started: true }),
      readCandidate: async () => { if (failure === 'cors') throw new Error('Failed to fetch'); return failure === 'missing' ? null : 'data:image/webp;base64,AAAA'; }
    };
    f.chrome.scripting = { executeScript: async options => {
      if (options.files) return [];
      // Chrome can resolve a rejected page execution without a usable result.
      if (failure === 'transport' && options.args[0] === 'readCandidate') return [{ frameId: 0, result: null }];
      try { return [{ frameId: 0, result: await options.func(...options.args) }]; }
      catch { return [{ frameId: 0, result: null }]; }
    } };
    runtime.run('worker.js');
    const collected = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'images', tabId: 7 });
    await waitFor(() => f.state.storage.nestPreparations?.some(job => job.state === 'selecting' && job.candidates));
    const selected = await new Promise(resolve => f.state.listeners.message({ action: 'images-picked', jobId: collected.id, ids: ['0'] }, { id: f.chrome.runtime.id, tab: f.state.tab, frameId: 0, url: f.state.tab.url }, resolve));
    assert.equal(selected.ok, true, failure);
    const prep = f.state.storage.nestPreparations.find(job => job.id === collected.id);assert.equal(prep.state, 'queued', prep.error);assert.equal(prep.done, 1);
    const body = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method === 'POST').options.body);
    assert.equal(body.mode, 'download');assert.equal(body.url, candidates[0].url);assert.equal(body.sourcePageUrl, f.state.tab.url);assert.equal(body.sourceImageUrl, candidates[0].url);assert.equal(body.imageData, undefined);
  }
});

test('context image collection falls back when page PNG data is missing', async () => {
  const f = mock(), runtime = scriptContext(f);runtime.context.window.__nestCollector = { readImage: async () => undefined };
  f.chrome.scripting = { executeScript: async options => options.files ? [] : [{ frameId: 0, result: await options.func(...options.args) }] };
  runtime.run('worker.js');f.state.listeners.context({ menuItemId: 'nest-image', srcUrl: 'https://cdn.test/emoticon' }, f.state.tab);
  await waitFor(() => f.state.badges.some(badge => badge.text === 'OK'));
  const body = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method === 'POST').options.body);
  assert.equal(body.mode, 'download');assert.equal(body.url, 'https://cdn.test/emoticon');
});

test('inline image failures show the page error without enqueueing an invalid image', async () => {
  const f = mock(), runtime = scriptContext(f), candidates = [{ id: '0', url: null, title: 'inline' }];
  runtime.context.window.__nestCollector = { discover: () => candidates, pickImages: () => ({}), readCandidate: async () => { throw new Error('Inline image decode failed'); } };
  f.chrome.scripting = { executeScript: async options => options.files ? [] : [{ frameId: 0, result: await options.func(...options.args) }] };
  runtime.run('worker.js');const collected = await f.chrome.runtime.sendMessage({ action: 'collect', mode: 'images', tabId: 7 });
  await waitFor(() => f.state.storage.nestPreparations?.some(job => job.state === 'selecting' && job.candidates));
  await new Promise(resolve => f.state.listeners.message({ action: 'images-picked', jobId: collected.id, ids: ['0'] }, { id: f.chrome.runtime.id, tab: f.state.tab, frameId: 0, url: f.state.tab.url }, resolve));
  const prep = f.state.storage.nestPreparations.find(job => job.id === collected.id);assert.equal(prep.state, 'failed');assert.equal(prep.error, 'Inline image decode failed');assert.equal(f.state.requests.length, 0);
});

test('options save validates locally, checks unsaved credentials, and removes local connection data', async () => {
  const f = mock(), document = dom(fs.readFileSync(path.join(root, 'options.html'), 'utf8'));
  const runtime = scriptContext(f, document); runtime.run('options.js'); await document.start();
  assert.equal(document.nodes.token.value, TOKEN); assert.match(fs.readFileSync(path.join(root, 'options.html'), 'utf8'), /id="token" type="password"/);
  document.nodes['base-url'].value = 'https://remote.test';
  await document.nodes['connection-form'].fire('submit'); assert.equal(f.state.storage.nestConnection.baseURL, Core.DEFAULT_BASE_URL); assert.equal(f.state.requests.length, 0);
  document.nodes['base-url'].value = 'http://127.0.0.1:41600'; document.nodes.token.value = 'b'.repeat(64);
  await document.nodes.check.fire('click'); assert.equal(f.state.requests[0].url, 'http://127.0.0.1:41600/api/status'); assert.equal(f.state.storage.nestConnection.token, TOKEN);
  await document.nodes['connection-form'].fire('submit'); assert.equal(f.state.storage.nestConnection.token, 'b'.repeat(64));
  assert.equal(document.nodes['settings-status'].textContent.includes('b'.repeat(64)), false);
  f.state.storage.nestCaptureDefaults = { tags: ['One'] }; await document.nodes.clear.fire('click');
  assert.equal(f.state.storage.nestConnection, undefined); assert.equal(f.state.storage.nestCaptureDefaults, undefined); assert.equal(document.nodes.token.value, ''); assert.deepEqual(f.state.logs, []);
});

test('popup safely renders tab/folder text and routes bookmark collection through the worker', async () => {
  const f = mock(), worker = scriptContext(f); worker.run('worker.js');
  f.state.tab.title = '<img src=x onerror=alert(1)>';
  const document = dom(fs.readFileSync(path.join(root, 'popup.html'), 'utf8'));
  const runtime = scriptContext(f, document); runtime.run('popup.js'); await document.start();
  assert.equal(document.nodes['page-title'].textContent, f.state.tab.title); assert.equal(document.nodes['save-bookmark'].disabled, false);
  assert.equal(document.nodes.folder.children[0].textContent, 'References');
  document.nodes.tags.value = 'Work, work, Reference'; document.nodes.folder.value = 'folder-1';
  await document.nodes['save-bookmark'].fire('click');
  const body = JSON.parse(f.state.requests.find(request => request.url.endsWith('/api/capture/jobs') && request.options.method==='POST').options.body);
  assert.equal(body.mode, 'bookmark'); assert.deepEqual(body.tags, ['Work', 'Reference']); assert.equal(body.folderId, 'folder-1');
  assert.match(document.nodes['capture-status'].textContent, /대기열/); assert.equal(document.nodes['save-bookmark'].disabled, false); assert.deepEqual(f.state.logs, []);
});
