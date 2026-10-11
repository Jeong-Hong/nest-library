'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { _electron } = require('playwright-core');
const root = path.resolve(__dirname, '..');
const run = 'run-' + Date.now();
const out = path.join(root, 'work', 'verification');
fs.mkdirSync(out, { recursive: true });
const fixture = path.join(out, 'import-fixture.svg');
fs.writeFileSync(fixture, '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#df8f64"/><circle cx="60" cy="40" r="23" fill="#ffeccc"/></svg>');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const original = { hash: hash(fixture), mtime: fs.statSync(fixture).mtimeMs };
const errors = [];
const results = [];
const env = { ...process.env, NEST_TEST_MODE: '1', NEST_TEST_RUN: run, TEMP: path.join(root, 'work', 'tmp'), TMP: path.join(root, 'work', 'tmp') };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
async function launch() {
  app = await _electron.launch({ executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), args: [root], env, timeout: 30000 });
  page = await app.firstWindow();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.setDefaultTimeout(10000);
  await page.waitForFunction(() => window.library && document.querySelectorAll('.item-card').length > 0);
}
async function cards(n) { await page.waitForFunction(expected => document.querySelectorAll('.item-card').length === expected, n); }
async function saved(id, field, value) { await page.waitForFunction(async expected => (await window.library.snapshot()).items.find(i => i.id === expected.id)?.[expected.field] === expected.value, { id, field, value }); }
async function check(name, work) { await work(); results.push({ name, passed: true }); console.log('PASS ' + name); }
async function screenshot(file) {
  const data = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage({ x: 0, y: 0, width: 1450, height: 930 }, { stayHidden: true, stayAwake: true })).toPNG().toString('base64'));
  const pixels = Buffer.from(data, 'base64');
  assert.ok(pixels.length > 5000, 'rendered screenshot must contain pixels');
  fs.writeFileSync(file, pixels);
}
async function main() {
  await launch();
  await check('isolated startup and loaded original samples', async () => {
    await cards(12);
    const state = await page.evaluate(async () => ({ info: await library.info(), snapshot: await library.snapshot(), requireType: typeof require }));
    assert.equal(state.info.testMode, true);
    assert.ok(state.info.root.startsWith(path.join(root, 'work', 'ui-tests', run)));
    assert.equal(state.requireType, 'undefined');
    assert.equal(state.snapshot.items.length, 12);
    assert.ok(state.snapshot.items.every(i => i.width > 0 && i.height > 0));
    await page.waitForFunction(() => { const images = [...document.querySelectorAll('.thumbnail img')]; return images.length >= 6 && images.filter(i => i.complete && i.naturalWidth > 0).length >= 6; });
  });
  const firstId = await page.locator('.item-card').first().getAttribute('data-item-id');
  await check('explicit metadata save persists name, tags, notes and rating', async () => {
    await page.locator('#card-' + firstId).click();
    await page.locator('#field-name').fill('검증용 이미지');
    await page.locator('#field-tags').fill('검증태그, 개인자료');
    await page.locator('#field-notes').fill('원본과 분리된 라이브러리 메모');
    await page.locator('#field-rating button').nth(3).click();
    await page.locator('#inspector-save').click();
    await saved(firstId, 'name', '검증용 이미지');
    const item = await page.evaluate(async id => (await library.snapshot()).items.find(i => i.id === id), firstId);
    assert.deepEqual(item.tags, ['검증태그', '개인자료']);
    assert.equal(item.notes, '원본과 분리된 라이브러리 메모');
    assert.equal(item.rating, 4);
  });
  await check('search, exclusion and file filters', async () => {
    await page.locator('#search-input').fill('검증태그'); await cards(1);
    await page.locator('#search-input').fill('검증태그 -이미지'); await cards(0);
    await page.locator('#search-input').fill(''); await cards(12);
    await page.locator('#filter-button').click();
    await page.locator('#filter-kind').selectOption('video'); await cards(0);
    await page.locator('#filter-kind').selectOption('image'); await cards(12);
    await page.locator('#filter-ext').fill('svg'); await cards(12);
    await page.locator('#filter-rating').selectOption('4');
    await page.waitForFunction(() => document.querySelectorAll('.item-card').length === 4);
    await page.locator('#reset-filters').click(); await cards(12);
    await page.locator('#filter-button').click();
  });
  let folderId;
  await check('folder creation and assignment', async () => {
    await page.locator('#add-folder-button').click();
    await page.locator('#new-folder-name').fill('개인 검증 폴더');
    await page.locator('#dialog-submit').click();
    await page.waitForFunction(() => !document.getElementById('form-dialog').open);
    const state = await page.evaluate(() => library.snapshot());
    folderId = state.folders.find(f => f.name === '개인 검증 폴더').id;
    await cards(0);
    await page.locator('#nav-all').click(); await cards(12);
    await page.locator('#card-' + firstId).click();
    await page.locator('#field-folders input[value="' + folderId + '"]').check();
    await page.locator('#inspector-save').click();
    await page.waitForFunction(async value => (await library.snapshot()).items.find(i => i.id === value.id).folderIds.includes(value.folderId), { id: firstId, folderId });
    await page.locator('[data-folder-id="' + folderId + '"]').click(); await cards(1);
  });
  await check('smart folder AND rules', async () => {
    await page.locator('#add-smart-button').click();
    await page.locator('#new-smart-name').fill('검증 스마트 폴더');
    await page.locator('#new-smart-tags').fill('검증태그');
    await page.locator('#new-smart-kind').selectOption('image');
    await page.locator('#new-smart-rating').fill('4');
    await page.locator('#dialog-submit').click();
    await page.waitForFunction(() => !document.getElementById('form-dialog').open);
    await cards(1);
    assert.equal(await page.locator('.item-card').first().getAttribute('data-item-id'), firstId);
    await page.locator('#nav-all').click(); await cards(12);
  });
  await check('image preview and keyboard controls', async () => {
    await page.locator('#card-' + firstId).click();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('preview-dialog').open && document.querySelector('#preview-content img')?.naturalWidth > 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('preview-dialog').open);
    await page.keyboard.press('Control+f');
    assert.equal(await page.locator('#search-input').evaluate(i => i === document.activeElement), true);
    await page.locator('#card-' + firstId).click();
  });
  await check('soft trash and restore preserve copied file', async () => {
    const mediaBefore = await page.evaluate(async id => (await fetch(library.mediaUrl(id))).text(), firstId);
    await page.keyboard.press('Delete'); await cards(11);
    await page.locator('#nav-trash').click(); await cards(1);
    await page.locator('#card-' + firstId).click();
    await page.getByRole('button', { name: '복원', exact: true }).click(); await cards(0);
    await page.locator('#nav-all').click(); await cards(12);
    const mediaAfter = await page.evaluate(async id => (await fetch(library.mediaUrl(id))).text(), firstId);
    assert.equal(mediaAfter, mediaBefore);
  });
  await check('multiple selection and batch tag addition', async () => {
    await page.locator('.item-card').nth(0).click();
    await page.locator('.item-card').nth(1).click({ modifiers: ['Control'] });
    const selected = await page.locator('.item-card.selected').evaluateAll(nodes => nodes.map(n => n.dataset.itemId));
    assert.equal(selected.length, 2);
    await page.locator('#field-tags').fill('일괄검증');
    await page.locator('#inspector-save').click();
    await page.waitForFunction(async ids => (await library.snapshot()).items.filter(i => ids.includes(i.id)).every(i => i.tags.includes('일괄검증')), selected);
  });
  await check('real file import and duplicate rejection preserve source', async () => {
    await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, fixture);
    await page.locator('#import-button').click(); await cards(13);
    await page.locator('#import-button').click();
    await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some(n => n.textContent.includes('중복 1개')));
    await cards(13);
    assert.equal(hash(fixture), original.hash);
    assert.equal(fs.statSync(fixture).mtimeMs, original.mtime);
  });
  await check('settings and metadata export stay inside test project', async () => {
    await page.locator('#layout-waterfall').click();
    await page.locator('#thumbnail-size').fill('210');
    await page.locator('#sort-select').selectOption('name:asc');
    await page.waitForFunction(async () => { const settings = (await library.snapshot()).settings; return settings.layout === 'waterfall' && settings.thumbnailSize === 210 && settings.sort === 'name' && settings.order === 'asc'; });
    const result = await page.evaluate(() => library.exportMetadata());
    assert.ok(result.path.startsWith(path.join(root, 'work', 'ui-tests', run, 'exports')));
    assert.equal(JSON.parse(fs.readFileSync(result.path)).items.length, 13);
    await page.locator('#card-' + firstId).click();
    await page.waitForFunction(() => document.getElementById('field-name')?.value === '검증용 이미지');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await screenshot(path.join(out, 'nest-library.png'));
  });
  await check('restart restores data and view settings', async () => {
    await app.close(); app = null;
    await launch(); await cards(13);
    assert.equal(await page.locator('#layout-waterfall').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#thumbnail-size').inputValue(), '210');
    assert.equal(await page.locator('#sort-select').inputValue(), 'name:asc');
    await page.locator('#card-' + firstId).click();
    assert.equal(await page.locator('#field-name').inputValue(), '검증용 이미지');
    assert.equal(await page.locator('#field-notes').inputValue(), '원본과 분리된 라이브러리 메모');
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), false);
  });
  assert.deepEqual(errors, [], 'renderer errors');
  console.log('UI integration ' + results.length + '/' + results.length + ' passed');
}
main().then(() => {
  fs.writeFileSync(path.join(out, 'ui-results.json'), JSON.stringify({ passed: true, run, results, errors, fixtureUnchanged: true }, null, 2));
}).catch(async error => {
  console.error(error);
  if (page && !page.isClosed()) await screenshot(path.join(out, 'failure.png')).catch(error => console.error('Screenshot: ' + error.message));
  fs.writeFileSync(path.join(out, 'ui-results.json'), JSON.stringify({ passed: false, run, results, errors, failure: error.stack }, null, 2));
  process.exitCode = 1;
}).finally(async () => { if (app) await app.close(); });
