'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Library, assertSafePath } = require('../src/store.cjs');
const { Library: JSONLibrary } = require('../src/legacy-store.cjs');
const { SearchIndex } = require('../src/search-index.cjs');

function fixture(t, legacy = false) {
  const Store = legacy ? JSONLibrary : Library;
  // Workspace-local temporary fixtures also work inside Windows AppContainer.
  const temporaryBase = path.resolve(__dirname, '../work/test-fixtures');
  fs.mkdirSync(temporaryBase, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(temporaryBase, 'eagle-replica-store-'));
  const sources = path.join(temporary, 'sources'); fs.mkdirSync(sources);
  const libraryRoot = path.join(temporary, 'owned-library');
  const library = new Store(libraryRoot);
  const opened = [];
  const context = { temporary, sources, libraryRoot, library, openLibrary() { const result = new Store(libraryRoot); opened.push(result); return result; }, file(name, bytes = name) {
    const result = path.join(sources, name); fs.writeFileSync(result, bytes); return result;
  } };
  t.after(() => {
    for (const instance of new Set([library, context.library, ...opened])) instance.close();
    const resolved = path.resolve(temporary);
    assert.ok(resolved.startsWith(`${path.resolve(temporaryBase)}${path.sep}eagle-replica-store-`));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return context;
}

test('import copies source bytes, records only owned metadata, and deduplicates by content', t => {
  const f = fixture(t);
  const source = f.file('Spring.txt', 'spring color notes');
  const sourceBefore = fs.statSync(source);
  const bytesBefore = fs.readFileSync(source);
  const folder = f.library.createFolder({ name: 'Moodboards' });
  const result = f.library.importFiles([source], { folderId: folder.id, tags: [' Green ', 'green', 'Nature'] });
  assert.equal(result.added.length, 1, JSON.stringify(result.skipped));
  assert.deepEqual(result.skipped, []);
  const item = result.added[0];
  assert.equal(item.name, 'Spring');
  assert.equal(item.ext, 'txt');
  assert.equal(item.sha256, crypto.createHash('sha256').update(bytesBefore).digest('hex'));
  assert.deepEqual(item.tags, ['Green', 'Nature']);
  assert.deepEqual(item.folderIds, [folder.id]);
  assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(item.id)), bytesBefore);
  assert.deepEqual(fs.readFileSync(source), bytesBefore);
  assert.equal(fs.statSync(source).mtimeMs, sourceBefore.mtimeMs);
  assert.equal(fs.statSync(source).size, sourceBefore.size);
  assert.equal(JSON.stringify(f.library.snapshot()).includes(source), false);
  assert.equal(Object.hasOwn(item, 'sourcePath'), false);
  const other = f.file('Renamed.pdf', bytesBefore);
  const duplicates = f.library.importFiles([source, other]);
  assert.equal(duplicates.duplicates.length, 2);
  assert.equal(duplicates.added.length, 0);
  assert.equal(duplicates.duplicates[0].existingId, item.id);
  assert.equal(f.library.snapshot().items.length, 1);
  assert.equal(fs.readdirSync(f.library.files).length, 1);
  assert.deepEqual(f.library.groupDuplicates(), []);
});

test('manifest persists across restart, uses immutable snapshots, and refuses different identities', t => {
  const f = fixture(t, true);
  const item = f.library.importFiles([f.file('saved.txt')]).added[0];
  f.library.updateItems([item.id], { name: 'Saved reference', notes: 'use in autumn', url: 'https://example.org/reference', rating: 4 });
  const snapshot = f.library.snapshot();
  snapshot.items[0].name = 'External mutation'; snapshot.settings.theme = 'light';
  const restarted = f.openLibrary();
  assert.equal(restarted.snapshot().items[0].name, 'Saved reference');
  assert.equal(restarted.snapshot().settings.theme, 'dark');
  const manifest = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  manifest.application = 'another-application';
  fs.writeFileSync(f.library.manifest, JSON.stringify(manifest));
  const before = fs.readFileSync(f.library.manifest);
  assert.throws(() => f.openLibrary(), /identity/);
  assert.deepEqual(fs.readFileSync(f.library.manifest), before);
  assert.equal(fs.readdirSync(f.library.files).length, 1);
});

test('protected Eagle installation and .library paths are never created or imported', t => {
  const f = fixture(t);
  const protectedRoot = path.join(f.temporary, 'My Assets.LIBRARY');
  assert.throws(() => new Library(protectedRoot), /protected/);
  assert.equal(fs.existsSync(protectedRoot), false);
  fs.mkdirSync(protectedRoot);
  const protectedFile = path.join(protectedRoot, 'metadata.txt'); fs.writeFileSync(protectedFile, 'keep untouched');
  const before = fs.readFileSync(protectedFile);
  const result = f.library.importFiles([protectedFile, 'C:\\Program Files\\Eagle\\resources\\app.asar']);
  assert.equal(result.skipped.length, 2);
  assert.match(result.skipped[0].reason, /protected/);
  assert.match(result.skipped[1].reason, /protected/);
  assert.deepEqual(fs.readFileSync(protectedFile), before);
  assert.throws(() => assertSafePath('C:\\Program Files (x86)\\Eagle\\assets'), /protected/);
});

test('junction/symlink ancestors, redirected storage, and dangling links are refused', t => {
  const f = fixture(t);
  const actual = path.join(f.temporary, 'real'); fs.mkdirSync(actual);
  fs.writeFileSync(path.join(actual, 'image.txt'), 'reference');
  const link = path.join(f.temporary, 'redirected');
  try { fs.symlinkSync(actual, link, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) return t.skip('OS did not permit creation of a test symlink.'); throw error; }
  assert.throws(() => new Library(path.join(link, 'library')), /links|reparse/);
  const result = f.library.importFiles([path.join(link, 'image.txt')]);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0].reason, /links|reparse/);
  const dangling = path.join(f.temporary, 'dangling');
  fs.symlinkSync(path.join(f.temporary, 'missing'), dangling, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => assertSafePath(dangling), /links/);
  // Replacing an owned files directory with a junction must fail before any write.
  fs.rmdirSync(f.library.files);
  fs.symlinkSync(actual, f.library.files, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => f.library.importFiles([f.file('safe.txt')]), /links|reparse/);
  assert.deepEqual(fs.readdirSync(actual), ['image.txt']);
});

test('folder hierarchy includes descendants and rejects cycles or unknown IDs atomically', t => {
  const f = fixture(t);
  const parent = f.library.createFolder({ name: 'Art' });
  const child = f.library.createFolder({ name: 'Posters', parentId: parent.id });
  const grandchild = f.library.createFolder({ name: '2026', parentId: child.id });
  const asset = f.library.importFiles([f.file('poster.txt')], { folderId: grandchild.id }).added[0];
  assert.equal(f.library.query({ folderId: parent.id })[0].id, asset.id);
  const before = f.library.snapshot();
  assert.throws(() => f.library.updateFolder(parent.id, { parentId: grandchild.id }), /cycle/);
  assert.throws(() => f.library.updateFolder(child.id, { parentId: child.id }), /cycle/);
  assert.throws(() => f.library.createFolder({ name: 'Missing', parentId: 'missing' }), /Unknown/);
  assert.throws(() => f.library.updateItems([asset.id], { folderIds: ['missing'] }), /Unknown/);
  assert.deepEqual(f.library.snapshot(), before);
  f.library.updateFolder(child.id, { name: 'Prints', parentId: null });
  assert.equal(f.library.query({ folderId: parent.id }).length, 0);
});

test('metadata changes validate whole batches before committing and search across metadata', t => {
  const f = fixture(t);
  const first = f.library.importFiles([f.file('One.txt')]).added[0];
  const second = f.library.importFiles([f.file('Two.txt')]).added[0];
  f.library.updateItems([first.id, second.id], { tags: [' Palette ', 'PALETTE'], rating: 5, notes: 'Violet highlights', url: 'https://example.org/boards' });
  assert.equal(f.library.query({ search: 'violet' }).length, 2);
  assert.equal(f.library.query({ search: 'BOARDS' }).length, 2);
  assert.equal(f.library.query({ search: 'one violet' }).length, 1);
  assert.equal(f.library.query({ search: 'violet -one' }).length, 1);
  assert.equal(f.library.query({ search: '"violet highlights" -two' })[0].id, first.id);
  assert.equal(f.library.query({ search: 'violet nonexistent' }).length, 0);
  assert.equal(f.library.query({ tag: 'palette', minRating: 4 }).length, 2);
  assert.equal(f.library.query({ untagged: true }).length, 0);
  assert.equal(f.library.query({ unfiled: true }).length, 2);
  assert.deepEqual(f.library.query({ sort: 'name', order: 'asc' }).map(item => item.name), ['One', 'Two']);
  const before = f.library.snapshot();
  for (const patch of [{ name: ' ' }, { name: 'x'.repeat(256) }, { tags: [1] }, { rating: 6 }, { rating: 2.5 }, { url: 'javascript:alert(1)' }, { url: 'https://user:secret@example.org' }, { notes: '\0' }, { fileName: '../../escape' }]) {
    assert.throws(() => f.library.updateItems([first.id, second.id], patch));
  }
  assert.throws(() => f.library.updateItems([first.id, 'unknown'], { name: 'No partial update' }), /Unknown/);
  assert.deepEqual(f.library.snapshot(), before);
});

test('recursive smart folders and UI condition syntax filter kind, tags, names, extension, rating and size', t => {
  const f = fixture(t);
  const first = f.library.importFiles([f.file('Nature.txt', 'tiny')], { tags: ['Nature'] }).added[0];
  const second = f.library.importFiles([f.file('Other.pdf', 'a larger test reference file')]).added[0];
  f.library.updateItems([first.id], { rating: 4 });
  const smart = f.library.createSmartFolder({ name: 'Nature picks', rules: { all: [
    { field: 'tags', op: 'contains', value: 'nature' },
    { field: 'rating', op: 'gte', value: 4 },
    { any: [{ field: 'ext', op: 'equals', value: '.txt' }, { field: 'name', op: 'contains', value: 'absent' }] },
    { field: 'size', op: 'lt', value: 10 },
  ] } });
  assert.deepEqual(f.library.query({ smartFolderId: smart.id }).map(item => item.id), [first.id]);
  const uiSmart = f.library.createSmartFolder({ name: 'All documents', rules: { match: 'all', conditions: [{ field: 'kind', op: 'eq', value: 'document' }, { field: 'rating', op: 'gte', value: 0 }] } });
  assert.equal(f.library.query({ smartFolderId: uiSmart.id }).length, 2);
  const sizes = f.library.createSmartFolder({ name: 'Larger PDFs', rules: { all: [{ field: 'ext', op: 'in', value: ['PDF'] }, { field: 'size', op: 'gt', value: 10 }] } });
  assert.equal(f.library.query({ smartFolderId: sizes.id })[0].id, second.id);
  assert.throws(() => f.library.createSmartFolder({ name: 'Unsafe', rules: { field: '__proto__', op: 'eq', value: '' } }), /Unsupported/);
  assert.throws(() => f.library.query({ smartFolderId: 'missing' }), /Unknown/);
});

test('trash is reversible and preserves every owned byte, including duplicate handling', t => {
  const f = fixture(t);
  const source = f.file('Keep.txt', 'never erase originals');
  const item = f.library.importFiles([source]).added[0];
  const owned = f.library.resolveItemFile(item.id), before = fs.readFileSync(owned);
  f.library.trashItems([item.id]);
  assert.equal(f.library.query().length, 0);
  assert.equal(f.library.query({ trash: true }).length, 1);
  assert.equal(f.library.query({ trash: 'all' }).length, 1);
  assert.equal(f.library.importFiles([source]).duplicates.length, 1);
  assert.deepEqual(fs.readFileSync(owned), before);
  f.library.restoreItems([item.id]);
  assert.equal(f.library.query()[0].trashedAt, null);
  assert.equal(f.library.query({ trash: true }).length, 0);
  assert.deepEqual(fs.readFileSync(source), before);
});

test('failed manifest replacement rolls back copied files and leaves prior state intact', t => {
  const f = fixture(t, true);
  f.library.importFiles([f.file('Existing.txt')]);
  const beforeManifest = fs.readFileSync(f.library.manifest);
  const beforeFiles = fs.readdirSync(f.library.files);
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => { if (to === f.library.manifest) throw new Error('Simulated disk failure'); return rename(from, to); };
  try { assert.throws(() => f.library.importFiles([f.file('New.txt')]), /Simulated disk failure/); }
  finally { fs.renameSync = rename; }
  assert.deepEqual(fs.readFileSync(f.library.manifest), beforeManifest);
  assert.deepEqual(fs.readdirSync(f.library.files), beforeFiles);
  assert.equal(f.library.snapshot().items.length, 1);
  assert.equal(fs.readdirSync(f.libraryRoot).some(name => name.endsWith('.tmp')), false);
});

test('import rejects executables, directories, and missing files without touching them', t => {
  const f = fixture(t);
  const exe = f.file('Never.exe', Buffer.from('MZ executable fixture'));
  const script = f.file('Never.ps1', 'Write-Output Test');
  const result = f.library.importFiles([exe, script, f.sources, path.join(f.sources, 'missing.png')]);
  assert.equal(result.added.length, 0);
  assert.equal(result.skipped.length, 4);
  assert.equal(fs.readFileSync(exe, 'utf8'), 'MZ executable fixture');
  assert.equal(fs.readFileSync(script, 'utf8'), 'Write-Output Test');
  assert.equal(fs.readdirSync(f.library.files).length, 0);
});

test('bounded PNG header extraction and settings validation persist', t => {
  const f = fixture(t);
  const png = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(640, 16); png.writeUInt32BE(480, 20);
  const item = f.library.importFiles([f.file('Header.png', png)]).added[0];
  assert.equal(item.width, 640); assert.equal(item.height, 480); assert.equal(item.kind, 'image');
  f.library.setSettings({ thumbnailSize: 240, theme: 'light', sortBy: 'size', sortDirection: 'asc' });
  assert.equal(f.openLibrary().snapshot().settings.thumbnailSize, 240);
  assert.throws(() => f.library.updateSettings({ thumbnailSize: 10000 }), /Invalid/);
  assert.throws(() => f.library.updateSettings({ externalPath: 'C:\\Program Files\\Eagle' }), /Invalid/);
});

test('UI layout and sort settings survive restart, stay synchronized, and reject invalid batches', t => {
  const f = fixture(t);
  const saved = f.library.setSettings({ layout: 'waterfall', thumbnailSize: 210, sort: 'modifiedAt', order: 'asc', inspectorVisible: false });
  assert.equal(saved.layout, 'waterfall');
  assert.equal(saved.sort, 'modifiedAt'); assert.equal(saved.sortBy, 'modifiedAt');
  assert.equal(saved.order, 'asc'); assert.equal(saved.sortDirection, 'asc');
  assert.equal(saved.inspectorVisible, false);
  const restarted = f.openLibrary();
  assert.deepEqual(restarted.snapshot().settings, saved);
  assert.doesNotThrow(() => restarted.query());
  restarted.setSettings({ layout: 'list', sortBy: 'name', sortDirection: 'desc' });
  assert.equal(restarted.snapshot().settings.sort, 'name');
  assert.equal(restarted.snapshot().settings.order, 'desc');
  const before = restarted.snapshot();
  for (const patch of [{ layout: 'unsafe', thumbnailSize: 220 }, { inspectorVisible: 'false' }, { sort: 'sourcePath' }, { order: 'random' }, { sort: 'name', sortBy: 'size' }, { order: 'asc', sortDirection: 'desc' }]) {
    assert.throws(() => restarted.setSettings(patch));
  }
  assert.deepEqual(restarted.snapshot(), before);
});

test('SVG dimensions use numeric root attributes or inert viewBox values without executing markup', t => {
  const f = fixture(t);
  const inputs = [
    ['attributes.svg', '<svg width="320" height="180"><script>throw Error("never execute")</script></svg>'],
    ['viewbox.svg', '<svg viewBox="-10 20 180 360"><rect/></svg>'],
    ['aspect.svg', '<svg width="640" viewBox="0 0 320 180"/>'],
    ['invalid.svg', '<svg width="calc(1 + 2)" height="&entity;" viewBox="0 0 NaN Infinity"/>'],
  ];
  const items = f.library.importFiles(inputs.map(([name, content]) => f.file(name, content))).added;
  assert.deepEqual(items.map(item => [item.width, item.height]), [[320, 180], [180, 360], [640, 360], [undefined, undefined]]);
  assert.ok(items.every(item => item.kind === 'image'));
});

test('folder subtree deletion removes only memberships and preserves active, trashed, and original asset bytes', t => {
  const f = fixture(t);
  const parent = f.library.createFolder({ name: 'Project' });
  const child = f.library.createFolder({ name: 'Child', parentId: parent.id });
  const grandchild = f.library.createFolder({ name: 'Grandchild', parentId: child.id });
  const survivor = f.library.createFolder({ name: 'Survivor' });
  const sources = [f.file('active.txt'), f.file('trashed.txt')];
  const items = f.library.importFiles(sources, { folderId: grandchild.id, tags: ['Keep'] }).added;
  f.library.updateItems([items[0].id], { folderIds: [parent.id, child.id, survivor.id] });
  f.library.trashItems([items[1].id]);
  const owned = items.map(item => f.library.resolveItemFile(item.id));
  const before = [...sources, ...owned].map(file => fs.readFileSync(file));
  const deleted = f.library.deleteFolder(parent.id);
  assert.deepEqual(new Set(deleted.deletedFolderIds), new Set([parent.id, child.id, grandchild.id]));
  assert.deepEqual(new Set(deleted.updatedItemIds), new Set(items.map(item => item.id)));
  const snapshot = f.library.snapshot();
  assert.equal(snapshot.items.length, 2);
  assert.deepEqual(snapshot.folders.map(folder => folder.id), [survivor.id]);
  assert.deepEqual(snapshot.items[0].folderIds, [survivor.id]);
  assert.deepEqual(snapshot.items[1].folderIds, []);
  assert.ok(snapshot.items[1].trashedAt);
  assert.ok(snapshot.items.every(item => item.tags.includes('Keep')));
  [...sources, ...owned].forEach((file, index) => assert.deepEqual(fs.readFileSync(file), before[index]));
  assert.equal(fs.readdirSync(f.library.files).length, 2);
  assert.throws(() => f.library.deleteFolder('missing'), /Unknown/);
});

test('inherited folder auto tags apply on import and new membership without removing earlier tags', t => {
  const f = fixture(t);
  const parent = f.library.createFolder({ name: 'Parent', autoTags: ['Inherited', 'BLUE'] });
  const leaf = f.library.createFolder({ name: 'Leaf', parentId: parent.id, autoTags: ['Leaf', 'blue'] });
  const imported = f.library.importFiles([f.file('import.txt')], { folderId: leaf.id, tags: ['Manual', 'blue'] }).added[0];
  assert.deepEqual(imported.tags, ['Manual', 'blue', 'Inherited', 'Leaf']);
  const initiallyUnfiled = f.library.importFiles([f.file('later.txt')], { tags: ['Earlier'] }).added[0];
  const updated = f.library.updateItems([initiallyUnfiled.id], { folderIds: [leaf.id], tags: ['Extra'] })[0];
  assert.deepEqual(updated.tags, ['Earlier', 'Extra', 'Inherited', 'BLUE', 'Leaf']);
  f.library.updateFolder(parent.id, { autoTags: ['Future'] });
  const noNewMembership = f.library.updateItems([initiallyUnfiled.id], { folderIds: [leaf.id] })[0];
  assert.equal(noNewMembership.tags.includes('Future'), true);
  const removed = f.library.updateItems([initiallyUnfiled.id], { folderIds: [] })[0];
  assert.deepEqual(removed.tags, [...updated.tags, 'Future']);
  const readded = f.library.updateItems([initiallyUnfiled.id], { folderIds: [leaf.id] })[0];
  assert.ok(readded.tags.includes('Future'));
  assert.ok(readded.tags.includes('Earlier'));
  assert.equal(readded.tags.filter(tag => tag.toLowerCase() === 'blue').length, 1);
});

test('folder moves and fractional ordering persist while invalid changes and cycles remain atomic', t => {
  const f = fixture(t);
  const first = f.library.createFolder({ name: 'First' });
  const second = f.library.createFolder({ name: 'Second' });
  const third = f.library.createFolder({ name: 'Third' });
  assert.deepEqual(f.library.snapshot().folders.map(folder => folder.order), [0, 1, 2]);
  f.library.updateFolder(third.id, { order: 0.5 });
  f.library.updateFolder(second.id, { parentId: third.id, order: 0 });
  const restarted = f.openLibrary();
  assert.equal(restarted.snapshot().folders.find(folder => folder.id === third.id).order, 0.5);
  assert.equal(restarted.snapshot().folders.find(folder => folder.id === second.id).parentId, third.id);
  const before = restarted.snapshot();
  assert.throws(() => restarted.updateFolder(third.id, { parentId: second.id, order: 9 }), /cycle/);
  for (const order of [-1, NaN, Infinity, '2', null]) assert.throws(() => restarted.updateFolder(first.id, { name: 'No partial update', order }), /order/);
  assert.throws(() => restarted.createFolder({ name: 'Invalid', order: null }), /order/);
  assert.throws(() => restarted.updateFolder(first.id, { autoTags: [' '] }), /Tag/);
  assert.deepEqual(restarted.snapshot(), before);
});

test('tag group CRUD and global rename, merge, and removal deduplicate case-insensitively without touching files', t => {
  const f = fixture(t);
  const folder = f.library.createFolder({ name: 'Auto', autoTags: ['Original', 'Unused'] });
  const items = f.library.importFiles([f.file('first.txt'), f.file('second.txt')], { folderId: folder.id, tags: ['Target', 'Second'] }).added;
  f.library.trashItems([items[1].id]);
  const group = f.library.createTagGroup({ name: 'Palette', tags: ['Original', 'Second', 'target', 'TARGET'], color: '#F0a' });
  assert.deepEqual(group.tags, ['Original', 'Second', 'target']);
  const beforeBytes = items.map(item => fs.readFileSync(f.library.resolveItemFile(item.id)));
  const renamed = f.library.renameTag('ORIGINAL', 'Renamed');
  assert.deepEqual(new Set(renamed.updatedItemIds), new Set(items.map(item => item.id)));
  assert.deepEqual(renamed.updatedGroupIds, [group.id]);
  assert.deepEqual(renamed.updatedFolderIds, [folder.id]);
  const merged = f.library.mergeTags(['renamed', 'SECOND'], 'Target');
  assert.equal(merged.updatedItemIds.length, 2);
  assert.deepEqual(f.library.snapshot().tagGroups[0].tags, ['Target']);
  assert.deepEqual(f.library.snapshot().folders[0].autoTags, ['Target', 'Unused']);
  assert.ok(f.library.snapshot().items.every(item => JSON.stringify(item.tags) === JSON.stringify(['Target', 'Unused'])));
  f.library.updateTagGroup(group.id, { name: 'Updated palette', color: '#123abc', tags: ['Target', 'New', 'new'] });
  assert.deepEqual(f.library.snapshot().tagGroups[0].tags, ['Target', 'New']);
  f.library.removeTags(['TARGET', 'unused']);
  assert.ok(f.library.snapshot().items.every(item => item.tags.length === 0));
  assert.deepEqual(f.library.snapshot().tagGroups[0].tags, ['New']);
  assert.deepEqual(f.library.snapshot().folders[0].autoTags, []);
  const restarted = f.openLibrary();
  assert.equal(restarted.snapshot().tagGroups[0].name, 'Updated palette');
  assert.deepEqual(restarted.deleteTagGroup(group.id), { deletedTagGroupId: group.id });
  assert.equal(restarted.snapshot().tagGroups.length, 0);
  assert.equal(restarted.snapshot().items.length, 2);
  items.forEach((item, index) => assert.deepEqual(fs.readFileSync(restarted.resolveItemFile(item.id)), beforeBytes[index]));
});

test('invalid tag operations and failed metadata replacement leave all records intact', t => {
  const f = fixture(t, true);
  const folder = f.library.createFolder({ name: 'Keep', autoTags: ['Old'] });
  const item = f.library.importFiles([f.file('keep.txt')], { folderId: folder.id }).added[0];
  const group = f.library.createTagGroup({ name: 'Keep', tags: ['Old'], color: '#abc' });
  const before = f.library.snapshot();
  assert.throws(() => f.library.createTagGroup({ name: ' ', tags: [] }));
  assert.throws(() => f.library.updateTagGroup(group.id, { name: 'Partial', color: 'url(unsafe)' }), /color/);
  assert.throws(() => f.library.updateTagGroup('missing', { name: 'Unknown' }), /Unknown/);
  assert.throws(() => f.library.deleteTagGroup('missing'), /Unknown/);
  assert.throws(() => f.library.renameTag('Old', ' '));
  assert.throws(() => f.library.mergeTags([], 'New'), /source/);
  assert.throws(() => f.library.removeTags([1]), /text/);
  assert.deepEqual(f.library.snapshot(), before);
  const previousManifest = fs.readFileSync(f.library.manifest), previousBytes = fs.readFileSync(f.library.resolveItemFile(item.id));
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => { if (to === f.library.manifest) throw new Error('Simulated metadata failure'); return rename(from, to); };
  try {
    assert.throws(() => f.library.renameTag('Old', 'New'), /metadata failure/);
    assert.throws(() => f.library.deleteFolder(folder.id), /metadata failure/);
  } finally { fs.renameSync = rename; }
  assert.deepEqual(f.library.snapshot(), before);
  assert.deepEqual(fs.readFileSync(f.library.manifest), previousManifest);
  assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(item.id)), previousBytes);
});

test('v0.1 app manifests backfill folder and tag-group fields without overwriting existing metadata or version', t => {
  const f = fixture(t, true);
  const parent = f.library.createFolder({ name: 'Existing' });
  f.library.createFolder({ name: 'Nested', parentId: parent.id });
  const item = f.library.importFiles([f.file('legacy.txt')], { folderId: parent.id, tags: ['Original tag'] }).added[0];
  const legacy = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  delete legacy.tagGroups;
  legacy.folders.forEach(folder => { delete folder.autoTags; delete folder.order; });
  delete legacy.settings.layout; delete legacy.settings.sort; delete legacy.settings.order;
  fs.writeFileSync(f.library.manifest, JSON.stringify(legacy));
  const legacyBytes = fs.readFileSync(f.library.manifest);
  const restarted = f.openLibrary(), migrated = restarted.snapshot();
  assert.deepEqual(migrated.tagGroups, []);
  assert.deepEqual(migrated.folders.map(folder => folder.autoTags), [[], []]);
  assert.deepEqual(migrated.folders.map(folder => folder.order), [0, 1]);
  assert.deepEqual(migrated.items, legacy.items);
  assert.deepEqual(fs.readFileSync(f.library.manifest), legacyBytes);
  restarted.updateFolder(parent.id, { name: 'Existing renamed' });
  const persisted = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  assert.equal(persisted.version, 1);
  assert.deepEqual(persisted.tagGroups, []);
  assert.deepEqual(persisted.items[0], item);
  assert.equal(persisted.folders[1].order, 1);
  assert.deepEqual(f.openLibrary().snapshot().folders[0].autoTags, []);
  assert.equal(f.openLibrary().snapshot().folders[0].name, 'Existing renamed');
});

function advancedFixture(t) {
  const f = fixture(t, true);
  const items = f.library.importFiles([
    f.file('Landscape.svg', '<svg width="100" height="50"><rect width="100"/></svg>'),
    f.file('Portrait.svg', '<svg width="50" height="100"><rect height="100"/></svg>'),
    f.file('Notes.txt', 'unknown dimensions'),
  ]).added;
  const manifest = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  const added = ['2026-10-01T00:00:00.000Z', '2026-10-02T23:59:59.999Z', '2026-10-03T12:00:00.000Z'];
  const modified = ['2026-10-04T22:00:00.000Z', '2026-10-05T00:00:00.000Z', '2026-10-06T12:00:00.000Z'];
  manifest.items.forEach((item, index) => { item.addedAt = added[index]; item.modifiedAt = modified[index]; });
  fs.writeFileSync(f.library.manifest, JSON.stringify(manifest));
  f.library = f.openLibrary();
  return { ...f, items };
}

test('advanced date ranges include whole UTC days and distinguish added from modified timestamps', t => {
  const f = advancedFixture(t), [landscape, portrait, notes] = f.items;
  assert.deepEqual(f.library.query({ addedAfter: '2026-10-02', addedBefore: '2026-10-02' }).map(item => item.id), [portrait.id]);
  assert.deepEqual(new Set(f.library.query({ modifiedAfter: '2026-10-05', modifiedBefore: '2026-10-06' }).map(item => item.id)), new Set([portrait.id, notes.id]));
  assert.deepEqual(f.library.query({ addedBefore: '2026-10-02T23:00:00.000Z' }).map(item => item.id), [landscape.id]);
  const day = f.library.createSmartFolder({ name: 'Added on October 2', rules: { field: 'addedAt', op: 'equals', value: '2026-10-02' } });
  assert.deepEqual(f.library.query({ smartFolderId: day.id }).map(item => item.id), [portrait.id]);
  for (const filters of [{ addedAfter: '2026-02-30' }, { modifiedBefore: 'tomorrow' }, { addedAfter: '2026-10-03', addedBefore: '2026-10-01' }, { addedAfter: '2026-10-01T00:00:00' }]) assert.throws(() => f.library.query(filters), /Date|date/);
});

test('numeric dimensions, aspect, duration and approximate palette filters use known fixture metadata', t => {
  const f = advancedFixture(t), [landscape, portrait] = f.items;
  f.library.updateMediaMetadata(landscape.id, { colors: ['#F00', '#ff0000'], dominantColor: '#f10', duration: 12 });
  f.library.updateMediaMetadata(portrait.id, { colors: ['#00ff00'], duration: 25 });
  assert.deepEqual(f.library.query({ minWidth: 100, maxWidth: 100 }).map(item => item.id), [landscape.id]);
  assert.deepEqual(f.library.query({ maxAspect: 1 }).map(item => item.id), [portrait.id]);
  assert.deepEqual(f.library.query({ minRatio: 1.9, maxRatio: 2.1 }).map(item => item.id), [landscape.id]);
  assert.equal(f.library.query({ minHeight: 0 }).length, 2);
  assert.deepEqual(f.library.query({ minDuration: 10, maxDuration: 20 }).map(item => item.id), [landscape.id]);
  assert.equal(f.library.query({ minSize: landscape.size, maxSize: landscape.size }).some(item => item.id === landscape.id), true);
  assert.deepEqual(f.library.query({ color: '#f00', colorTolerance: 0 }).map(item => item.id), [landscape.id]);
  assert.deepEqual(f.library.query({ color: '#e90000', colorTolerance: 24 }).map(item => item.id), [landscape.id]);
  assert.equal(f.library.query({ color: '#e90000', colorTolerance: 0 }).length, 0);
  for (const filters of [{ minWidth: 200, maxWidth: 100 }, { minSize: -1 }, { minAspect: '1.5' }, { color: 'red' }, { colorTolerance: 443 }]) assert.throws(() => f.library.query(filters));
});

test('tag and folder inclusion/exclusion expose independent all/any logic and direct versus descendant membership', t => {
  const f = fixture(t);
  const parent = f.library.createFolder({ name: 'Parent' }), child = f.library.createFolder({ name: 'Child', parentId: parent.id }), outside = f.library.createFolder({ name: 'Outside' });
  const a = f.library.importFiles([f.file('A.txt')], { folderId: child.id, tags: ['red', 'blue'] }).added[0];
  const b = f.library.importFiles([f.file('B.txt')], { folderId: outside.id, tags: ['red'] }).added[0];
  const c = f.library.importFiles([f.file('C.txt')], { folderId: child.id, tags: ['blue'] }).added[0];
  f.library.updateItems([c.id], { folderIds: [child.id, outside.id] });
  assert.deepEqual(f.library.query({ includeTags: ['RED', 'blue'], tagsMatch: 'all' }).map(item => item.id), [a.id]);
  assert.equal(f.library.query({ includeTags: ['red', 'blue'], tagsMatch: 'any' }).length, 3);
  assert.equal(f.library.query({ excludeTags: ['red', 'blue'] }).length, 0);
  assert.deepEqual(new Set(f.library.query({ excludeTags: ['red', 'blue'], excludeTagsMatch: 'all' }).map(item => item.id)), new Set([b.id, c.id]));
  assert.deepEqual(f.library.query({ includeFolders: [parent.id, outside.id], foldersMatch: 'all' }).map(item => item.id), [c.id]);
  assert.equal(f.library.query({ includeFolders: [parent.id, outside.id], foldersMatch: 'any' }).length, 3);
  assert.equal(f.library.query({ includeFolders: [parent.id], foldersRecursive: false }).length, 0);
  assert.equal(f.library.query({ includeFolders: [child.id], foldersRecursive: false }).length, 2);
  assert.deepEqual(new Set(f.library.query({ excludeFolders: [parent.id, outside.id], excludeFoldersMatch: 'all' }).map(item => item.id)), new Set([a.id, b.id]));
  assert.deepEqual(f.library.query({ folderId: parent.id, excludeTags: ['red'] }).map(item => item.id), [c.id]);
  assert.deepEqual(f.library.query({ tag: 'red', includeTags: ['blue'] }).map(item => item.id), [a.id]);
  assert.throws(() => f.library.query({ includeFolders: ['missing'] }), /Unknown/);
  assert.throws(() => f.library.query({ tagsMatch: 'implicit' }), /all or any/);
  assert.throws(() => f.library.query({ foldersRecursive: 'yes' }), /boolean/);
});

test('nested smart conditions inherit parent rules, support updates and reject cycles before subtree deletion', t => {
  const f = advancedFixture(t), [a, b, c] = f.items;
  f.library.updateItems([a.id, b.id], { rating: 4 });
  f.library.updateItems([c.id], { rating: 1, tags: ['blocked'] });
  f.library.updateMediaMetadata(a.id, { colors: ['#ff0000'] });
  const parent = f.library.createSmartFolder({ name: 'Rated', rules: { field: 'rating', op: 'gte', value: 4 } });
  const child = f.library.createSmartFolder({ name: 'Red landscape', parentId: parent.id, rules: { all: [
    { field: 'aspect', op: 'gte', value: 1 },
    { not: { field: 'tags', op: 'contains', value: 'blocked' } },
    { any: [{ field: 'color', op: 'near', value: { color: '#f10', tolerance: 18 } }, { field: 'name', op: 'equals', value: 'absent' }] },
  ] } });
  const grandchild = f.library.createSmartFolder({ name: 'October', parentId: child.id, rules: { field: 'addedAt', op: 'equals', value: '2026-10-01' } });
  assert.deepEqual(f.library.query({ smartFolderId: grandchild.id }).map(item => item.id), [a.id]);
  const before = f.library.snapshot();
  assert.throws(() => f.library.updateSmartFolder(parent.id, { parentId: grandchild.id, name: 'No partial name' }), /cycle/);
  assert.throws(() => f.library.updateSmartFolder(child.id, { parentId: 'missing' }), /Unknown/);
  assert.deepEqual(f.library.snapshot(), before);
  f.library.updateSmartFolder(child.id, { name: 'Portraits', rules: { field: 'height', op: 'gt', value: 75 } });
  assert.deepEqual(f.library.query({ smartFolderId: child.id }).map(item => item.id), [b.id]);
  assert.equal(f.library.query({ smartFolderId: grandchild.id }).length, 0);
  const filesBefore = fs.readdirSync(f.library.files);
  const deleted = f.library.deleteSmartFolder(parent.id);
  assert.deepEqual(new Set(deleted.deletedSmartFolderIds), new Set([parent.id, child.id, grandchild.id]));
  assert.equal(f.library.snapshot().smartFolders.length, 0);
  assert.equal(f.library.snapshot().items.length, 3);
  assert.deepEqual(fs.readdirSync(f.library.files), filesBefore);
});

test('smart normalization rejects invalid colors, dates, IDs, operators, depth and excessive rule nodes', t => {
  const f = fixture(t);
  let deep = { field: 'name', op: 'contains', value: 'test' };
  for (let index = 0; index < 12; index++) deep = { not: deep };
  const excessive = { all: Array.from({ length: 11 }, () => ({ any: Array.from({ length: 100 }, () => ({ field: 'rating', op: 'gte', value: 0 })) })) };
  for (const rules of [deep, excessive, { not: { all: [] }, all: [] }, { field: 'color', op: 'near', value: { color: '#ff0000', tolerance: -1 } }, { field: 'addedAt', op: 'gte', value: '2026-02-30' }, { field: 'folders', op: 'contains', value: 'missing' }, { field: 'width', op: 'gte', value: Infinity }, { field: 'name', op: 'execute', value: 'bad' }, { field: '__proto__', op: 'eq', value: 'bad' }]) assert.throws(() => f.library.createSmartFolder({ name: 'Invalid', rules }));
  assert.equal(f.library.snapshot().smartFolders.length, 0);
});

test('trusted media normalization persists bounded EXIF and dHash while public edits and invalid metadata remain blocked', t => {
  const f = fixture(t), item = f.library.importFiles([f.file('asset.txt', 'owned byte fixture')]).added[0];
  const file = f.library.resolveItemFile(item.id), beforeBytes = fs.readFileSync(file), beforeTime = fs.statSync(file).mtimeMs;
  const saved = f.library.updateMediaMetadata(item.id, { width: 320, height: 180, duration: 2.5, colors: ['#F0A', '#ff00aa'], dominantColor: '#fff', hasAlpha: true, frameCount: 1, pageCount: 3, previewStatus: 'ready', mediaError: '', exif: { Make: ' Camera ', Model: 'Local fixture', ISO: 200, FNumber: 2.8, ExposureTime: '1/200', DateTimeOriginal: '2026:10:01 12:00:00', Orientation: 6, ColorSpace: 1 }, perceptualHash: 'ABCDEF0123456789' });
  assert.deepEqual(saved.colors, ['#ff00aa']);
  assert.equal(saved.dominantColor, '#ffffff');
  assert.equal(saved.exif.Make, 'Camera');
  assert.equal(saved.perceptualHash, 'abcdef0123456789');
  assert.equal(saved.duration, 2.5);
  assert.equal(f.openLibrary().snapshot().items[0].perceptualHash, saved.perceptualHash);
  const before = f.library.snapshot();
  for (const patch of [{ width: 0 }, { height: Infinity }, { duration: -1 }, { colors: ['red'] }, { colors: Array(33).fill('#fff') }, { perceptualHash: 'not-a-hash' }, { exif: { GPSLatitude: 1 } }, { exif: { Make: { nested: true } } }, { exif: { ISO: Infinity } }, { exif: { Make: 'x'.repeat(2049) } }, { width: 42, fileName: 'bad' }, { previewStatus: 'run-script' }]) assert.throws(() => f.library.updateMediaMetadata(item.id, patch));
  assert.throws(() => f.library.updateItems([item.id], { width: 42 }), /Unsupported/);
  assert.deepEqual(f.library.snapshot(), before);
  const cleared = f.library.updateMediaMetadata(item.id, { exif: null, width: null, colors: [], dominantColor: null });
  assert.equal(Object.hasOwn(cleared, 'exif'), false);
  assert.equal(Object.hasOwn(cleared, 'width'), false);
  assert.deepEqual(cleared.colors, []);
  assert.deepEqual(fs.readFileSync(file), beforeBytes);
  assert.equal(fs.statSync(file).mtimeMs, beforeTime);
});

test('tag edits rewrite nested smart literals and folder deletion removes stale smart folder references', t => {
  const f = fixture(t), folder = f.library.createFolder({ name: 'Target folder' });
  const item = f.library.importFiles([f.file('tagged.txt')], { folderId: folder.id, tags: ['Old', 'Other'] }).added[0];
  const smart = f.library.createSmartFolder({ name: 'Tags', rules: { all: [{ field: 'tags', op: 'any', value: ['Old', 'Other'] }, { not: { field: 'tags', op: 'contains', value: 'Remove' } }] } });
  const direct = f.library.createSmartFolder({ name: 'Direct', rules: { field: 'folders', op: 'contains', value: folder.id, recursive: false } });
  assert.equal(f.library.query({ smartFolderId: direct.id })[0].id, item.id);
  assert.deepEqual(f.library.renameTag('OLD', 'Renamed').updatedSmartFolderIds, [smart.id]);
  f.library.mergeTags(['Renamed', 'Other'], 'Merged');
  assert.deepEqual(f.library.snapshot().smartFolders.find(candidate => candidate.id === smart.id).rules.all[0].value, ['Merged']);
  f.library.removeTags(['Merged', 'Remove']);
  const rules = f.library.snapshot().smartFolders.find(candidate => candidate.id === smart.id).rules;
  assert.deepEqual(rules.all[0].value, []);
  assert.deepEqual(rules.all[1], { not: { any: [] } });
  assert.equal(f.library.query({ smartFolderId: smart.id }).length, 0);
  const removed = f.library.deleteFolder(folder.id);
  assert.deepEqual(removed.updatedSmartFolderIds, [direct.id]);
  assert.deepEqual(f.library.snapshot().smartFolders.find(candidate => candidate.id === direct.id).rules, { any: [] });
  assert.doesNotThrow(() => f.openLibrary());
  assert.equal(f.library.snapshot().items.length, 1);
});

test('3D model inputs retain copied bytes and expose consistent MIME and kind filters', t => {
  const f = fixture(t);
  const fixtures = [
    ['mesh.obj', 'v 0 0 0\nv 1 0 0\nf 1 2 3\n', 'text/plain'],
    ['mesh.stl', 'solid fixture\nendsolid fixture\n', 'model/stl'],
    ['mesh.glb', Buffer.from('glTF-binary-fixture'), 'model/gltf-binary'],
    ['mesh.gltf', '{"asset":{"version":"2.0"},"scenes":[]}', 'model/gltf+json'],
  ];
  const paths = fixtures.map(([name, bytes]) => f.file(name, bytes));
  const items = f.library.importFiles(paths).added;
  assert.equal(items.length, 4);
  items.forEach((item, index) => {
    assert.equal(item.kind, 'model');
    assert.equal(item.mime, fixtures[index][2]);
    assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(item.id)), fs.readFileSync(paths[index]));
  });
  f.library.importFiles([f.file('plain.txt', 'plain text')]);
  assert.equal(f.library.query({ kind: 'model' }).length, 4);
  assert.equal(f.library.query({ kind: 'document' }).length, 1);
  const smart = f.library.createSmartFolder({ name: '3D', rules: { field: 'kind', op: 'equals', value: 'model' } });
  assert.equal(f.library.query({ smartFolderId: smart.id }).length, 4);
});

test('single-item lookup and paginated queries return isolated metadata with stable totals and revisions', t => {
  const f = fixture(t);
  const items = f.library.importFiles(Array.from({ length: 7 }, (_, index) => f.file(`Item${index}.txt`))).added;
  f.library.updateMediaMetadata(items[0].id, { exif: { Make: 'Fixture' } });
  const single = f.library.getItem(items[0].id);
  single.name = 'Outside mutation'; single.exif.Make = 'Changed';
  assert.equal(f.library.getItem(items[0].id).name, 'Item0');
  assert.equal(f.library.getItem(items[0].id).exif.Make, 'Fixture');
  assert.throws(() => f.library.getItem('missing'), /Unknown/);
  const all = f.library.query({ sort: 'name', order: 'asc' });
  const page = f.library.queryPage({ sort: 'name', order: 'asc' }, { offset: 2, limit: 3 });
  assert.deepEqual(page.items, all.slice(2, 5));
  assert.deepEqual([page.total, page.offset, page.limit, page.nextOffset], [7, 2, 3, 5]);
  page.items[0].name = 'Outside page mutation';
  assert.equal(f.library.getItem(items[2].id).name, 'Item2');
  const tail = f.library.queryPage({ sort: 'name' }, { offset: 5, limit: 3 });
  assert.equal(tail.items.length, 2); assert.equal(tail.nextOffset, null);
  assert.equal(tail.revision, page.revision);
  const beyond = f.library.queryPage({}, { offset: 99, limit: 5 });
  assert.deepEqual(beyond.items, []); assert.equal(beyond.total, 7);
  for (const options of [{ offset: -1 }, { offset: 0.5 }, { limit: 0 }, { limit: 501 }, { limit: '20' }]) assert.throws(() => f.library.queryPage({}, options), /Page/);
});

test('media batches validate every entry and commit once, preserving bytes and atomic failure behavior', t => {
  const f = fixture(t, true), items = f.library.importFiles([f.file('one.txt'), f.file('two.txt')]).added;
  const revision = f.library.queryPage().revision;
  const rename = fs.renameSync;
  let commits = 0;
  fs.renameSync = (from, to) => { if (to === f.library.manifest) commits++; return rename(from, to); };
  let updated;
  try { updated = f.library.updateMediaMetadataBatch([{ id: items[1].id, patch: { width: 200, height: 100 } }, { id: items[0].id, patch: { colors: ['#F00'], perceptualHash: '0123456789abcdef' } }]); }
  finally { fs.renameSync = rename; }
  assert.equal(commits, 1);
  assert.deepEqual(updated.map(item => item.id), [items[1].id, items[0].id]);
  assert.equal(f.library.queryPage().revision, revision + 1);
  const before = f.library.snapshot(), manifest = fs.readFileSync(f.library.manifest);
  assert.throws(() => f.library.updateMediaMetadataBatch([{ id: items[0].id, patch: { width: 50 } }, { id: items[1].id, patch: { height: -1 } }]));
  assert.throws(() => f.library.updateMediaMetadataBatch([{ id: items[0].id, patch: {} }, { id: items[0].id, patch: {} }]), /duplicate/);
  assert.throws(() => f.library.updateMediaMetadataBatch([{ id: 'missing', patch: {} }]), /Unknown/);
  assert.deepEqual(f.library.updateMediaMetadataBatch([]), []);
  assert.deepEqual(f.library.snapshot(), before);
  assert.deepEqual(fs.readFileSync(f.library.manifest), manifest);
});

test('FTS trigram candidates preserve exact substring, quote, exclusion, short and Unicode search semantics', t => {
  const f = fixture(t, true);
  const items = f.library.importFiles(Array.from({ length: 5 }, (_, index) => f.file(`search${index}.txt`))).added;
  const metadata = [
    { name: 'Alpha palette', tags: ['Red', 'Blue'], notes: 'violet highlights' },
    { name: 'alpha study', tags: ['red'], notes: 'violetshade' },
    { name: 'plain 😀ab', tags: ['한국어 테스트'], notes: 'İstanbul Straße CAFÉ' },
    { name: 'quote a"bc', tags: [], notes: 'percent 100% _literal a*b' },
    { name: 'negative alpha', tags: [], notes: 'test blocked' },
  ];
  items.forEach((item, index) => f.library.updateItems([item.id], metadata[index]));
  const terms = ['alpha', 'alpha violet', '"violet highlights"', 'violet -palette', '-blocked', 're', '😀a', '😀ab', 'İst', 'straße', 'CAFÉ', '한국어', 'a"bc', 'a*b', '100%', '_literal', '한국', '"not present"'];
  f.library._searchIndex = new SearchIndex(f.libraryRoot, { assertSafePath, DatabaseSync: null });
  const exact = terms.map(search => f.library.query({ search }).map(item => item.id));
  f.library.close(); f.library._searchIndex = undefined;
  terms.forEach((search, index) => assert.deepEqual(f.library.query({ search }).map(item => item.id), exact[index], search));
  const info = f.library.getSearchIndexInfo();
  assert.equal(info.ready, true, info.error);
  assert.equal(info.rebuilds, 1);
  const page = f.library.queryPage({ search: 'alpha' }, { offset: 1, limit: 1 });
  assert.equal(page.total, 3); assert.equal(page.items.length, 1);
  assert.equal(f.library.getSearchIndexInfo().rebuilds, 1);
});

test('search cache refreshes after mutations and restart, detects manifest edits, and falls back on corruption', t => {
  const f = fixture(t, true), item = f.library.importFiles([f.file('Alpha.txt', 'self-owned bytes')], { tags: ['Original'] }).added[0];
  assert.equal(f.library.query({ search: 'alpha' }).length, 1);
  assert.equal(f.library.getSearchIndexInfo().ready, true);
  f.library.updateItems([item.id], { name: 'Different needle' });
  assert.equal(f.library.query({ search: 'alpha' }).length, 0);
  assert.equal(f.library.query({ search: 'needle' })[0].id, item.id);
  assert.equal(f.library.getSearchIndexInfo().refreshes, 1);
  f.library.renameTag('Original', 'Rewritten');
  assert.equal(f.library.query({ search: 'original' }).length, 0);
  assert.equal(f.library.query({ search: 'rewritten' }).length, 1);
  f.library.close();
  const restarted = f.openLibrary();
  assert.equal(restarted.query({ search: 'needle' })[0].id, item.id);
  assert.equal(restarted.getSearchIndexInfo().rebuilds, 0);
  restarted.close();
  const manual = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  manual.items[0].name = 'Externally edited fixture';
  fs.writeFileSync(f.library.manifest, JSON.stringify(manual));
  const edited = f.openLibrary();
  assert.equal(edited.query({ search: 'externally' })[0].id, item.id);
  assert.equal(edited.query({ search: 'needle' }).length, 0);
  edited.close();
  const manifest = fs.readFileSync(f.library.manifest);
  fs.writeFileSync(path.join(f.libraryRoot, 'cache', 'search-index.sqlite'), 'corrupt disposable cache');
  const corrupt = f.openLibrary();
  assert.equal(corrupt.query({ search: 'externally' })[0].id, item.id);
  assert.equal(corrupt.getSearchIndexInfo().ready, false);
  assert.equal(corrupt.getSearchIndexInfo().available, false);
  assert.deepEqual(fs.readFileSync(f.library.manifest), manifest);
  assert.equal(fs.readFileSync(corrupt.resolveItemFile(item.id), 'utf8'), 'self-owned bytes');
});

test('manual item orders are independent per folder, persistent and non-destructive', t => {
  const f = fixture(t), folder = f.library.createFolder({ name: 'First' }), other = f.library.createFolder({ name: 'Second' });
  const items = f.library.importFiles([f.file('A.txt'), f.file('B.txt'), f.file('C.txt')], { folderId: folder.id }).added;
  f.library.updateItems(items.map(item => item.id), { folderIds: [folder.id, other.id] });
  f.library.setFolderItemOrder(folder.id, [items[2].id, items[0].id, items[1].id]);
  f.library.setFolderItemOrder(other.id, [items[1].id, items[2].id, items[0].id]);
  const first = f.library.query({ folderId: folder.id, sort: 'manual' });
  assert.deepEqual(first.map(item => item.id), [items[2].id, items[0].id, items[1].id]);
  assert.deepEqual(f.library.query({ folderId: other.id, sort: 'manual' }).map(item => item.id), [items[1].id, items[2].id, items[0].id]);
  assert.deepEqual(f.openLibrary().query({ folderId: folder.id, sort: 'manual' }), first);
  assert.doesNotThrow(() => f.library.setSettings({ sort: 'manual' }));
  assert.equal(f.library.query().length, 3);
  assert.throws(() => f.library.setFolderItemOrder(folder.id, [items[0].id, items[0].id]), /unique/);
  const outside = f.library.importFiles([f.file('Outside.txt')]).added[0];
  assert.throws(() => f.library.setFolderItemOrder(folder.id, [outside.id]), /outside/);
  f.library.deleteFolder(folder.id);
  assert.equal(Object.hasOwn(f.library.snapshot().folderItemOrders, folder.id), false);
  assert.equal(f.library.snapshot().items.length, 4);
});

test('a redirected search cache falls back without adopting or writing to its target', t => {
  const f = fixture(t, true), item = f.library.importFiles([f.file('Alpha.txt')]).added[0];
  assert.equal(f.library.query({ search: 'alpha' })[0].id, item.id);
  f.library.close();
  const cache = path.join(f.libraryRoot, 'cache'), retained = path.join(f.libraryRoot, 'retained-cache');
  fs.renameSync(cache, retained);
  const target = path.join(f.temporary, 'different-owned-folder'); fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'sentinel.txt'), 'must remain untouched');
  try { fs.symlinkSync(target, cache, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) return t.skip('OS did not permit creation of a test symlink.'); throw error; }
  assert.equal(f.library.query({ search: 'alpha' })[0].id, item.id);
  assert.equal(f.library.getSearchIndexInfo().available, false);
  assert.match(f.library.getSearchIndexInfo().error, /links|reparse/);
  assert.deepEqual(fs.readdirSync(target), ['sentinel.txt']);
  assert.equal(fs.readFileSync(path.join(target, 'sentinel.txt'), 'utf8'), 'must remain untouched');
  assert.equal(fs.existsSync(path.join(retained, 'search-index.sqlite')), true);
});

test('annotations normalize bounded image geometry, persist independently and reject invalid batches atomically', t => {
  const f = fixture(t), item = f.library.importFiles([f.file('annotated.txt', 'unchanged owned annotation bytes')]).added[0];
  const file = f.library.resolveItemFile(item.id), bytes = fs.readFileSync(file), mtime = fs.statSync(file).mtimeMs;
  const noteId = crypto.randomUUID(), rectId = crypto.randomUUID();
  const note = { id: noteId.toUpperCase(), type: 'note', x: 0.2, y: 0.3, width: 0, height: 0, text: ' Point note ', color: '#F0A', time: 2.5 };
  const rect = { id: rectId, type: 'rect', x: 0.1, y: 0.2, width: 0.4, height: 0.5, text: 'Composition', color: '#ABCDEF' };
  const saved = f.library.setAnnotations(item.id, [note, rect]);
  assert.equal(saved.annotations[0].id, noteId);
  assert.equal(saved.annotations[0].text, 'Point note');
  assert.equal(saved.annotations[0].color, '#ff00aa');
  assert.equal(saved.annotations[1].color, '#abcdef');
  saved.annotations[0].text = 'external mutation';
  const before = f.library.snapshot(), manifest = fs.readFileSync(f.library.manifest), history = f.library.getHistoryInfo();
  assert.equal(f.library.getItem(item.id).annotations[0].text, 'Point note');
  assert.deepEqual(f.openLibrary().getItem(item.id).annotations, before.items[0].annotations);
  const invalid = [
    [{ ...rect, id: 'not-a-uuid' }], [{ ...rect, type: 'script' }], [{ ...rect, x: -1 }], [{ ...rect, y: 1.1 }],
    [{ ...rect, width: Infinity }], [{ ...rect, width: '0.4' }], [{ ...rect, x: 0.7 }], [{ ...rect, height: 0 }],
    [{ ...rect, text: 'x'.repeat(2049) }], [{ ...rect, color: 'red' }], [{ ...rect, sourcePath: 'outside' }],
    [{ ...note, time: -1 }], [{ ...note, time: 31536001 }], [rect, { ...rect, id: rectId.toUpperCase() }],
    Array.from({ length: 201 }, () => ({ ...note, id: crypto.randomUUID() })),
  ];
  for (const annotations of invalid) assert.throws(() => f.library.setAnnotations(item.id, annotations));
  assert.throws(() => f.library.updateItems([item.id], { annotations: [] }), /Unsupported/);
  assert.deepEqual(f.library.snapshot(), before);
  assert.deepEqual(f.library.getHistoryInfo(), history);
  assert.deepEqual(fs.readFileSync(f.library.manifest), manifest);
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.equal(fs.statSync(file).mtimeMs, mtime);
  assert.equal(f.library.undoMetadata().changed, true);
  assert.deepEqual(f.library.getItem(item.id).annotations, []);
  assert.equal(f.library.redoMetadata().changed, true);
  assert.deepEqual(f.library.getItem(item.id).annotations, before.items[0].annotations);
});

test('undo and redo preserve present media, settings and file identities while refreshing search and trash metadata', t => {
  const f = fixture(t), item = f.library.importFiles([f.file('Original.txt', 'own history byte fixture')]).added[0];
  assert.equal(f.library.getHistoryInfo().undoCount, 0);
  f.library.updateItems([item.id], { name: 'History needle', tags: ['Edited'], notes: 'Edited notes', rating: 4 });
  assert.equal(f.library.query({ search: 'needle' }).length, 1);
  assert.equal(f.library.getHistoryInfo().undoCount, 1);
  f.library.updateMediaMetadata(item.id, { width: 1920, height: 1080, colors: ['#123456'], exif: { Make: 'Current camera' }, perceptualHash: '0123456789abcdef' });
  f.library.setSettings({ theme: 'light', layout: 'list', thumbnailSize: 240 });
  const present = f.library.getItem(item.id), settings = f.library.snapshot().settings;
  const identityFields = ['id', 'fileName', 'originalName', 'sha256', 'size', 'ext', 'mime', 'kind', 'addedAt', 'width', 'height', 'colors', 'exif', 'perceptualHash', 'metadataUpdatedAt'];
  assert.equal(f.library.getHistoryInfo().undoCount, 1);
  assert.equal(f.library.undoMetadata().changed, true);
  assert.equal(f.library.getItem(item.id).name, 'Original');
  assert.equal(f.library.query({ search: 'needle' }).length, 0);
  for (const field of identityFields) assert.deepEqual(f.library.getItem(item.id)[field], present[field], field);
  assert.deepEqual(f.library.snapshot().settings, settings);
  assert.equal(f.library.getHistoryInfo().redoCount, 1);
  f.library.updateMediaMetadata(item.id, { width: 2048 });
  f.library.setSettings({ theme: 'dark' });
  assert.equal(f.library.getHistoryInfo().redoCount, 1);
  assert.equal(f.library.redoMetadata().changed, true);
  assert.equal(f.library.getItem(item.id).name, 'History needle');
  assert.equal(f.library.getItem(item.id).width, 2048);
  assert.equal(f.library.snapshot().settings.theme, 'dark');
  assert.equal(f.library.query({ search: 'needle' }).length, 1);
  f.library.trashItems([item.id]);
  assert.equal(f.library.query().length, 0);
  f.library.undoMetadata(); assert.equal(f.library.query().length, 1);
  f.library.redoMetadata(); assert.equal(f.library.query({ trash: true }).length, 1);
  f.library.restoreItems([item.id]);
  f.library.undoMetadata(); assert.equal(f.library.query({ trash: true }).length, 1);
  assert.equal(fs.readFileSync(f.library.resolveItemFile(item.id), 'utf8'), 'own history byte fixture');
});

test('folder, tag, smart, membership and manual order history restores whole metadata relationships without removing bytes', t => {
  const f = fixture(t), parent = f.library.createFolder({ name: 'Parent' }), child = f.library.createFolder({ name: 'Child', parentId: parent.id });
  const items = f.library.importFiles([f.file('One.txt'), f.file('Two.txt')], { folderId: child.id, tags: ['Old'] }).added;
  const group = f.library.createTagGroup({ name: 'Palette', tags: ['Old'], color: '#fff' });
  const smart = f.library.createSmartFolder({ name: 'Tagged', rules: { field: 'tags', op: 'contains', value: 'Old' } });
  f.library.setFolderItemOrder(child.id, items.map(item => item.id));
  f.library.clearMetadataHistory();
  const editable = () => {
    const snapshot = f.library.snapshot();
    snapshot.items.forEach(item => { delete item.modifiedAt; });
    return snapshot;
  };
  const before = editable(), files = items.map(item => f.library.resolveItemFile(item.id)), bytes = files.map(file => fs.readFileSync(file));
  f.library.updateFolder(parent.id, { autoTags: ['Inherited'] });
  f.library.updateFolder(child.id, { parentId: null, order: 4, name: 'Moved' });
  f.library.createFolder({ name: 'Temporary' });
  f.library.setFolderItemOrder(child.id, [items[1].id, items[0].id]);
  f.library.updateTagGroup(group.id, { color: '#f00', tags: ['Old', 'Extra'] });
  f.library.renameTag('Old', 'Renamed');
  f.library.updateSmartFolder(smart.id, { name: 'Renamed smart' });
  f.library.trashItems([items[0].id]);
  f.library.deleteFolder(child.id);
  const after = editable();
  assert.equal(f.library.getHistoryInfo().undoCount, 9);
  for (let index = 0; index < 9; index++) assert.equal(f.library.undoMetadata().changed, true);
  assert.deepEqual(editable(), before);
  assert.equal(f.library.undoMetadata().changed, false);
  for (let index = 0; index < 9; index++) assert.equal(f.library.redoMetadata().changed, true);
  assert.deepEqual(editable(), after);
  files.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), bytes[index]));
  f.library.deleteSmartFolder(smart.id); f.library.deleteTagGroup(group.id);
  f.library.undoMetadata(); f.library.undoMetadata();
  assert.equal(f.library.snapshot().tagGroups.length, 1);
  assert.equal(f.library.snapshot().smartFolders.length, 1);
  assert.equal(f.library.snapshot().items.length, 2);
});

test('new imports clear prior history only on success, and failed undo, redo or edits preserve both stacks atomically', t => {
  const f = fixture(t, true), source = f.file('First.txt', 'first own bytes'), first = f.library.importFiles([source]).added[0];
  f.library.updateItems([first.id], { name: 'Edited first' });
  const initialHistory = f.library.getHistoryInfo();
  assert.equal(f.library.importFiles([source]).duplicates.length, 1);
  assert.deepEqual(f.library.getHistoryInfo(), initialHistory);
  const nextSource = f.file('Second.txt', 'second own bytes');
  const rename = fs.renameSync;
  const rejectCommit = operation => {
    const snapshot = f.library.snapshot(), history = f.library.getHistoryInfo(), manifest = fs.readFileSync(f.library.manifest);
    fs.renameSync = (from, to) => { if (to === f.library.manifest) throw new Error('fixture replacement failure'); return rename(from, to); };
    try { assert.throws(operation, /fixture replacement failure/); }
    finally { fs.renameSync = rename; }
    assert.deepEqual(f.library.snapshot(), snapshot);
    assert.deepEqual(f.library.getHistoryInfo(), history);
    assert.deepEqual(fs.readFileSync(f.library.manifest), manifest);
  };
  rejectCommit(() => f.library.importFiles([nextSource]));
  assert.equal(fs.readdirSync(f.library.files).length, 1);
  rejectCommit(() => f.library.undoMetadata());
  f.library.undoMetadata();
  rejectCommit(() => f.library.redoMetadata());
  const redoHistory = f.library.getHistoryInfo();
  assert.throws(() => f.library.updateItems([first.id], { rating: 6 }));
  assert.deepEqual(f.library.getHistoryInfo(), redoHistory);
  rejectCommit(() => f.library.updateItems([first.id], { notes: 'failed edit' }));
  f.library.redoMetadata();
  const second = f.library.importFiles([nextSource]).added[0];
  assert.equal(f.library.getHistoryInfo().canUndo, false);
  assert.equal(f.library.undoMetadata().changed, false);
  f.library.updateItems([first.id], { name: 'Another edit' });
  f.library.undoMetadata();
  assert.equal(f.library.getItem(first.id).name, 'Edited first');
  assert.equal(f.library.getItem(second.id).name, 'Second');
  assert.equal(f.library.snapshot().items.length, 2);
  f.library.updateItems([first.id], { notes: 'new branch' });
  assert.equal(f.library.getHistoryInfo().canRedo, false);
  assert.equal(fs.readFileSync(f.library.resolveItemFile(second.id), 'utf8'), 'second own bytes');
});

test('history retains at most ten steps and a real 64 MiB UTF-8 budget, evicting older edits predictably', t => {
  const f = fixture(t), item = f.library.importFiles([f.file('steps.txt')]).added[0];
  for (let index = 0; index < 12; index++) f.library.updateItems([item.id], { notes: `Step ${index}` });
  assert.equal(f.library.getHistoryInfo().undoCount, 10);
  for (let index = 0; index < 10; index++) f.library.undoMetadata();
  assert.equal(f.library.getItem(item.id).notes, 'Step 1');
  assert.equal(f.library.undoMetadata().changed, false);
  for (let index = 0; index < 10; index++) f.library.redoMetadata();
  assert.equal(f.library.getItem(item.id).notes, 'Step 11');
  const items = f.library.importFiles(Array.from({ length: 15 }, (_, index) => f.file(`large${index}.txt`, `own-budget-file-${index}`))).added;
  const note = '한'.repeat(99990);
  for (let index = 0; index < 12; index++) f.library.updateItems(items.map(item => item.id), { notes: `${index}:${note}` });
  const info = f.library.getHistoryInfo();
  assert.equal(info.byteLimit, 64 * 1024 * 1024);
  assert.ok(info.bytes > 50 * 1024 * 1024 && info.bytes <= info.byteLimit);
  assert.ok(info.undoCount > 0 && info.undoCount < 10);
  for (let index = 0; index < info.undoCount; index++) f.library.undoMetadata();
  assert.ok(f.library.getItem(items[0].id).notes.startsWith('4:'));
  assert.equal(f.library.getHistoryInfo().canUndo, false);
  assert.equal(f.library.getHistoryInfo().bytes, info.bytes);
  assert.equal(fs.readFileSync(f.library.resolveItemFile(items[0].id), 'utf8'), 'own-budget-file-0');
});

test('older version-one manifests safely backfill annotations without writes and history remains session scoped', t => {
  const f = fixture(t, true), item = f.library.importFiles([f.file('older.txt')]).added[0];
  f.library.updateItems([item.id], { name: 'Persistent edit' });
  const old = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  delete old.items[0].annotations;
  fs.writeFileSync(f.library.manifest, JSON.stringify(old));
  const before = fs.readFileSync(f.library.manifest), reopened = f.openLibrary();
  assert.equal(reopened.getItem(item.id).name, 'Persistent edit');
  assert.deepEqual(reopened.getItem(item.id).annotations, []);
  assert.equal(reopened.getHistoryInfo().undoCount, 0);
  assert.deepEqual(fs.readFileSync(f.library.manifest), before);
  reopened.setAnnotations(item.id, [{ id: crypto.randomUUID(), type: 'note', x: 1, y: 1, width: 0, height: 0 }]);
  const current = JSON.parse(fs.readFileSync(f.library.manifest, 'utf8'));
  assert.equal(current.version, 1);
  assert.equal(current.items[0].annotations.length, 1);
  assert.equal(f.openLibrary().getHistoryInfo().undoCount, 0);
  current.items[0].annotations[0].x = 2;
  fs.writeFileSync(f.library.manifest, JSON.stringify(current));
  assert.throws(() => f.openLibrary(), /Annotation/);
});
