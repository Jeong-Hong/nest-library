'use strict';

// Opt-in live check. It only creates a fresh profile and library under this
// project's work directory; installed personal browser profiles are untouched.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');

const project = fs.realpathSync(process.env.NEST_LIVE_PROJECT || path.join(__dirname, '..'));
const { chromium } = require(path.join(project, 'node_modules', 'playwright-core'));
const { Library, assertSafePath } = require(path.join(project, 'src', 'store.cjs'));
const { LocalAPI } = require(path.join(project, 'src', 'local-api.cjs'));
const { CaptureService } = require(path.join(project, 'src', 'capture.cjs'));
const base = assertSafePath(path.join(project, 'work', 'test-fixtures'));
const output = assertSafePath(path.join(project, 'work', 'verification'));
const extension = assertSafePath(path.join(project, 'browser-extension'));
const knownBrowsers = process.platform === 'win32' ? [
  ['Edge', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'],
  ['Edge', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'],
  ['Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'],
  ['Chrome', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'],
] : [];
const report = { startedAt: new Date().toISOString(), status: 'running', checks: [], project, browser: null, constraints: { ownProfile: true, personalProfilesRead: false, browserInstalledOrDownloaded: false, headless: true, processWindowsHide: true }, requests: [] };
let runRoot, context, api, library, pageServer;

async function bounded(promise, ms, message) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })]); }
  finally { clearTimeout(timer); }
}
function check(name, detail) { report.checks.push({ name, passed: true, ...(detail ? { detail } : {}) }); }
function blocked(phase, reason) { report.status = 'blocked'; report.blocked = { phase, reason }; }

async function main() {
  const executable = knownBrowsers.find(([, executablePath]) => fs.existsSync(executablePath));
  if (!executable) { blocked('browser-presence', 'No browser found at the explicitly checked standard Edge/Chrome paths. No browser download or install attempted.'); return; }
  fs.mkdirSync(base, { recursive: true }); fs.mkdirSync(output, { recursive: true });
  runRoot = fs.mkdtempSync(path.join(base, 'extension-live-'));
  const profile = assertSafePath(path.join(runRoot, 'browser-profile'));
  report.browser = { name: executable[0], executablePath: executable[1] };
  report.profile = profile;
  report.extensionManifestSha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join(extension, 'manifest.json'))).digest('hex');

  // Playwright launches its own browser child. Force Windows' process option
  // inside this short-lived test process, rather than changing global settings.
  const originalSpawn = childProcess.spawn;
  childProcess.spawn = (command, args, options) => originalSpawn(command, args, { ...options, windowsHide: true });
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: executable[1], headless: true, timeout: 10000,
      ignoreDefaultArgs: ['--disable-extensions'], viewport: { width: 900, height: 640 },
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--headless=new', '--disable-background-networking', '--disable-default-apps', '--no-first-run', '--no-default-browser-check'],
    });
  } catch (error) { blocked('browser-launch', String(error.message).slice(0, 1800)); return; }
  finally { childProcess.spawn = originalSpawn; }
  report.browser.version = context.browser()?.version() || null;
  let worker = context.serviceWorkers().find(candidate => /^chrome-extension:\/\/[a-p]{32}\/worker\.js$/.test(candidate.url()));
  if (!worker) {
    try { worker = await context.waitForEvent('serviceworker', { timeout: 8000, predicate: candidate => /^chrome-extension:\/\/[a-p]{32}\/worker\.js$/.test(candidate.url()) }); }
    catch {
      blocked('extension-load', 'Browser launched successfully but no Nest extension service worker appeared within 8 seconds. The branded browser did not load the unpacked extension with --load-extension/--disable-extensions-except; no browser policy bypass, manual profile change, or browser download attempted.');
      report.observedServiceWorkerUrls = context.serviceWorkers().map(candidate => candidate.url());
      return;
    }
  }
  const extensionId = worker.url().split('/')[2]; report.extensionId = extensionId;
  check('MV3 worker loaded from unpacked extension');

  const data = path.join(runRoot, 'data'); fs.mkdirSync(data);
  library = new Library(path.join(data, 'library'));
  const capture = new CaptureService(data, () => library);
  api = new LocalAPI(data, () => library, capture);
  await api.start(0);
  const apiURL = api.info().url;
  api.server.prependListener('request', (request, response) => {
    const record = { method: request.method, path: request.url, origin: request.headers.origin || null };
    report.requests.push(record);
    response.once('finish', () => { record.status = response.statusCode; record.allowOrigin = response.getHeader('Access-Control-Allow-Origin') || null; });
  });
  pageServer = http.createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end('<!doctype html><html><head><title>Nest extension live fixture</title></head><body style="margin:0;background:#126a59;color:white;font:32px sans-serif;height:1500px"><h1>OWN TEST PAGE</h1><div style="height:200px;background:#d67820">Visible PNG fixture</div></body></html>');
  });
  await new Promise((resolve, reject) => { pageServer.once('error', reject); pageServer.listen(0, '127.0.0.1', resolve); });
  const pageURL = `http://127.0.0.1:${pageServer.address().port}/fixture`;
  const page = await context.newPage(); await page.goto(pageURL, { timeout: 5000 }); await page.bringToFront();
  await bounded(worker.evaluate(async config => { await client.saveConnection(config.baseURL, config.token); return client.status(); }, { baseURL: apiURL, token: api.token }), 5000, 'Extension status request exceeded 5 seconds');
  check('Extension own storage + Bearer API status request');
  const tabId = await worker.evaluate(async url => (await chrome.tabs.query({ url })).find(tab => tab.active)?.id, pageURL);
  assert.ok(Number.isInteger(tabId), 'Own HTTP page must be the active browser tab');
  const bookmark = await bounded(worker.evaluate(message => popupCapture(message), { mode: 'bookmark', tabId, tags: ['live-extension'], folderId: null }), 5000, 'Bookmark request exceeded 5 seconds');
  assert.equal(bookmark.status, 'saved');
  const savedBookmark = library.snapshot().items.find(item => item.url === pageURL && item.ext === 'txt');
  assert.ok(savedBookmark); assert.equal(savedBookmark.name, 'Nest extension live fixture');
  assert.ok(fs.readFileSync(library.resolveItemFile(savedBookmark.id), 'utf8').includes(pageURL));
  check('Real worker bookmark → authenticated LocalAPI → owned Library');

  const origin = `chrome-extension://${extensionId}`;
  const browserCaptureRequest = report.requests.find(request => request.method === 'POST' && request.path === '/api/capture');
  assert.equal(browserCaptureRequest?.origin, origin); assert.equal(browserCaptureRequest.allowOrigin, origin); assert.equal(browserCaptureRequest.status, 200);
  check('Actual browser capture POST carries the extension origin and matching CORS response');
  const cors = await fetch(`${apiURL}/api/capture`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' }, signal: AbortSignal.timeout(3000) });
  assert.equal(cors.status, 204); assert.equal(cors.headers.get('access-control-allow-origin'), origin);
  check('LocalAPI CORS preflight echoes the actual extension origin', 'Explicit loopback OPTIONS; actual browser request origin is recorded separately');

  // opening the action is an extension API call, not a toolbar click. Browser
  // activeTab grant may require a real click; report that limitation honestly.
  report.actionPopupOpenedByAPI = await bounded(worker.evaluate(async () => { try { await chrome.action.openPopup(); return true; } catch { return false; } }), 3000, 'Action open exceeded 3 seconds');
  try {
    const visible = await bounded(worker.evaluate(message => popupCapture(message), { mode: 'visible', tabId, tags: ['live-extension'], folderId: null }), 5000, 'Visible capture exceeded 5 seconds');
    assert.equal(visible.status, 'saved');
    const png = library.snapshot().items.find(item => item.url === pageURL && item.ext === 'png');
    assert.ok(png); const bytes = fs.readFileSync(library.resolveItemFile(png.id));
    assert.ok(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))); assert.ok(png.width > 0 && png.height > 0);
    check('Real captureVisibleTab PNG → LocalAPI → owned Library', { width: png.width, height: png.height });
    report.status = 'passed';
  } catch (error) { blocked('visible-activeTab', String(error.message).slice(0, 1000)); }
}

async function cleanup() {
  if (context) await bounded(context.close(), 5000, 'Browser close timeout').catch(error => { report.cleanupError = error.message; });
  if (api) await bounded(api.stop(), 3000, 'API stop timeout').catch(error => { report.cleanupError = error.message; });
  library?.close();
  if (pageServer) { pageServer.closeAllConnections(); await new Promise(resolve => pageServer.close(resolve)); }
  if (runRoot && !report.cleanupError) {
    const resolved = assertSafePath(runRoot), relative = path.relative(base, resolved);
    if (!relative.startsWith('extension-live-') || relative.includes(path.sep) || fs.realpathSync(resolved) !== resolved) throw new Error('Unsafe test fixture cleanup path');
    fs.rmSync(resolved, { recursive: true, force: true }); report.profileRemoved = true;
  }
}

(async () => {
  try { await bounded(main(), 28000, 'Live extension verification exceeded its 28-second deadline'); }
  catch (error) { report.status = 'failed'; report.failure = String(error.message).slice(0, 1800); process.exitCode = 1; }
  finally {
    try { await cleanup(); } catch (error) { report.cleanupError = String(error.message).slice(0, 500); process.exitCode = 1; }
    report.finishedAt = new Date().toISOString();
    fs.mkdirSync(output, { recursive: true });
    const reportPath = path.join(output, 'browser-extension-live-results.json'); fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({ status: report.status, checks: report.checks.length, blocked: report.blocked || null, report: reportPath, cleanupError: report.cleanupError || null }));
  }
})();
