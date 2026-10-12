const {waitFor}=require('./wait.cjs');
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('playwright-core');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'work', 'verification');
fs.mkdirSync(output, { recursive: true });
const env = { ...process.env, NEST_TEST_MODE: '1', NEST_TEST_RUN: 'extended-' + Date.now() };
delete env.ELECTRON_RUN_AS_NODE;
let app, page, folderId, itemId;
const results = [], errors = [];
async function check(name, fn) { await fn(); results.push({ name, passed: true }); console.log('PASS ' + name); }
async function closed() { await waitFor(page,() => !document.getElementById('form-dialog').open); }
async function snapshot() { return page.evaluate(() => library.snapshot()); }
async function folderContext(action) { await page.locator('[data-folder-id="' + folderId + '"]').click({ button: 'right' }); await page.locator('#folder-context-' + action).click(); }
async function tagOperation(action, sources, target) {
  await page.locator('#manage-tags-button').click();
  await page.locator('#tag-management-action').selectOption(action);
  await page.locator('#tag-management-source').fill(sources);
  if (action !== 'remove') await page.locator('#tag-management-target').fill(target);
  await page.locator('#dialog-submit').click(); await closed();
}
(async () => {
  app = await _electron.launch({ executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), args: [root], env });
  page = await app.firstWindow();await page.waitForURL('app-ui://nest/index.html'); page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await waitFor(page,() => document.querySelectorAll('.item-card').length === 12);
  itemId = (await snapshot()).items[0].id;
  await check('folder rename, move, auto tags and item assignment through UI', async () => {
    const parentId = (await snapshot()).folders[0].id;
    await page.locator('#add-folder-button').click();
    await page.locator('#new-folder-name').fill('단계 검증 폴더');
    await page.locator('#new-folder-parent').selectOption(parentId);
    await page.locator('#dialog-submit').click(); await closed();
    folderId = (await snapshot()).folders.find(f => f.name === '단계 검증 폴더').id;
    await folderContext('rename'); await page.locator('#folder-edit-name').fill('개인 컬렉션');
    await page.locator('#dialog-submit').click(); await closed();
    await folderContext('move'); await page.locator('#folder-edit-parent').selectOption('');
    await page.locator('#dialog-submit').click(); await closed();
    await folderContext('autotags'); await page.locator('#folder-edit-autotags').fill('프로젝트, 분류');
    await page.locator('#dialog-submit').click(); await closed();
    await page.locator('#nav-all').click();
    await page.locator('#card-' + itemId).click();
    await page.locator('#field-folders input[value="' + folderId + '"]').check();
    await page.locator('#inspector-save').click();
    await waitFor(page,async id => (await library.snapshot()).items.find(i => i.id === id).tags.includes('프로젝트'), itemId);
    const folder = (await snapshot()).folders.find(f => f.id === folderId);
    assert.equal(folder.name, '개인 컬렉션'); assert.equal(folder.parentId, null);
  });
  await check('tag groups and global rename/merge update assigned items and auto tags', async () => {
    await page.locator('#manage-tags-button').click();
    await page.locator('#add-tag-group-button').click();
    await page.locator('#tag-group-name').fill('내 분류');
    await page.locator('#tag-group-tags').fill('프로젝트, 분류');
    await page.locator('#tag-group-color').fill('#ff8800');
    await page.locator('#dialog-submit').click(); await closed();
    assert.equal((await snapshot()).tagGroups.find(g => g.name === '내 분류').color, '#ff8800');
    await tagOperation('rename', '프로젝트', '레퍼런스');
    await tagOperation('merge', '레퍼런스, 분류', '컬렉션');
    const state = await snapshot();
    assert.ok(state.items.find(i => i.id === itemId).tags.includes('컬렉션'));
    assert.deepEqual(state.folders.find(f => f.id === folderId).autoTags, ['컬렉션']);
    assert.deepEqual(state.tagGroups.find(g => g.name === '내 분류').tags, ['컬렉션']);
  });
  await check('folder subtree deletion preserves every asset and removes memberships', async () => {
    const child = await page.evaluate(id => library.createFolder({ name: '하위 검증', parentId: id }), folderId);
    await page.evaluate(({ id, childId }) => library.updateItems([id], { folderIds: [childId] }), { id: itemId, childId: child.id });
    await page.reload(); await waitFor(page,() => document.querySelectorAll('.item-card').length === 12);
    const bytes = await page.evaluate(async id => (await fetch(library.mediaUrl(id))).text(), itemId);
    await folderContext('delete');
    assert.ok((await page.locator('#folder-delete-explanation').textContent()).length > 10);
    await page.locator('#dialog-submit').click(); await closed();
    const state = await snapshot();
    assert.equal(state.items.length, 12);
    assert.ok(!state.folders.some(f => [folderId, child.id].includes(f.id)));
    assert.ok(!state.items.some(i => i.folderIds.some(id => [folderId, child.id].includes(id))));
    assert.equal(await page.evaluate(async id => (await fetch(library.mediaUrl(id))).text(), itemId), bytes);
  });
  await check('tag removal and group deletion leave files intact and persist', async () => {
    await tagOperation('remove', '컬렉션', '');
    await page.locator('#manage-tags-button').click();
    const groupId = (await snapshot()).tagGroups.find(g => g.name === '내 분류').id;
    await page.locator('[data-tag-group-id="' + groupId + '"] [data-tag-group-action="delete"]').click();
    await page.locator('#dialog-submit').click(); await closed();
    await page.reload(); await waitFor(page,() => document.querySelectorAll('.item-card').length === 12);
    const state = await snapshot();
    assert.ok(!state.tagGroups.some(g => g.id === groupId));
    assert.ok(!state.items.some(i => i.tags.includes('컬렉션')));
  });
  assert.deepEqual(errors, []);
})().then(() => fs.writeFileSync(path.join(output, 'extended-ui-results.json'), JSON.stringify({ passed: true, results, errors }, null, 2))).catch(error => { console.error(error); fs.writeFileSync(path.join(output, 'extended-ui-results.json'), JSON.stringify({ passed: false, results, errors, failure: error.stack }, null, 2)); process.exitCode = 1; }).finally(async () => { if (app) await app.close(); });
