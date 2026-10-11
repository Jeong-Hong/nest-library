'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Library: SQLiteLibrary } = require('../src/store.cjs');
const opened = new Set();
class Library extends SQLiteLibrary { constructor(...args) { super(...args); opened.add(this); } }
const closeOwned = root => { for (const lib of opened) if (lib.root === root || lib.root.startsWith(root + path.sep)) { lib.close(); opened.delete(lib); } };
const { BackupManager } = require('../src/backup.cjs');

function fixture(t) {
  const project = fs.realpathSync(path.join(__dirname, '..'));
  const base = path.join(project, 'work', 'test-fixtures');
  fs.mkdirSync(base, { recursive: true });
  const root = fs.mkdtempSync(path.join(base, 'backup-'));
  t.after(() => {
    closeOwned(root);
    const absolute = path.resolve(root);
    assert.ok(absolute.startsWith(`${path.resolve(base)}${path.sep}backup-`));
    assert.equal(fs.realpathSync(absolute), absolute);
    fs.rmSync(absolute, { recursive: true, force: true });
  });
  const dataRoot = path.join(root, 'data'); fs.mkdirSync(dataRoot);
  const sources = path.join(root, 'sources'); fs.mkdirSync(sources);
  const library = new Library(path.join(dataRoot, 'library'));
  const manager = new BackupManager(dataRoot);
  const restore = manager.restore.bind(manager); manager.restore = id => { const lib = restore(id); opened.add(lib); return lib; };
  return { root, dataRoot, sources, library, manager, add(name, bytes = name) {
    const source = path.join(sources, name); fs.writeFileSync(source, bytes);
    const imported = library.importFiles([source]); assert.equal(imported.added.length, 1, JSON.stringify(imported));
    return { source, item: imported.added[0], owned: library.resolveItemFile(imported.added[0].id) };
  } };
}

function backupRoot(f, id) { return path.join(f.manager.backups, id); }
function backupJSON(f, id) { return path.join(backupRoot(f, id), 'backup.json'); }
function read(file) { return fs.readFileSync(file); }
function changeJSON(file, transform) {
  const value = JSON.parse(fs.readFileSync(file, 'utf8')); transform(value); fs.writeFileSync(file, JSON.stringify(value));
}
function digest(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function backupState(f, id) {
  const root = backupRoot(f, id);
  return new Map(['backup.json', 'library.json', ...fs.readdirSync(path.join(root, 'files')).map(name => `files/${name}`)].map(name => [name, read(path.join(root, ...name.split('/')))]));
}
function assertBackupUntouched(f, id, state) {
  for (const [name, bytes] of state) assert.deepEqual(read(path.join(backupRoot(f, id), ...name.split('/'))), bytes);
}

test('full backup/restore preserves trash, every owned file, metadata, and the original library/source', t => {
  const f = fixture(t), active = f.add('active.txt', 'active bytes'), trashed = f.add('deleted.txt', 'deleted bytes');
  const folder = f.library.createFolder({ name: 'References', autoTags: ['Automatic'] });
  const group = f.library.createTagGroup({ name: 'Styles', tags: ['Personal'], color: '#abcdef' });
  f.library.updateItems([active.item.id], { folderIds: [folder.id], tags: ['Personal'], notes: 'remember', rating: 4 });
  f.library.trashItems([trashed.item.id]);
  f.library.createSmartFolder({ name: 'Starred', rules: { field: 'rating', op: 'gte', value: 4 } });
  f.library.updateSettings({ theme: 'light', thumbnailSize: 240 });
  // All files in the owned asset directory are backed up, including an orphan.
  fs.writeFileSync(path.join(f.library.files, 'unreferenced.txt'), 'preserve owned orphan');
  const original = read(f.library.manifest), originalSnapshot = f.library.snapshot();
  const sourceBefore = [active, trashed].map(file => ({ bytes: read(file.source), stat: fs.statSync(file.source), owned: read(file.owned) }));
  const created = f.manager.create(f.library);
  assert.equal(created.valid, true); assert.equal(created.itemCount, 2); assert.equal(created.fileCount, 3);
  assert.deepEqual(f.manager.list(), [created]);
  const metadata = JSON.parse(read(backupJSON(f, created.id)));
  for (const record of metadata.files) {
    const bytes = read(path.join(backupRoot(f, created.id), ...record.path.split('/')));
    assert.equal(record.size, bytes.length); assert.equal(record.sha256, digest(bytes));
  }
  const before = backupState(f, created.id), restored = f.manager.restore(created.id);
  assert.ok(restored instanceof SQLiteLibrary);
  assert.equal(path.dirname(restored.root), f.manager.restoredLibraries); assert.notEqual(restored.root, f.library.root);
  assert.deepEqual(restored.snapshot(), originalSnapshot); assert.equal(restored.state.libraryId, f.library.state.libraryId);
  assert.equal(restored.state.root, path.resolve(restored.root).replace(/\\/g, '/').toLowerCase());
  assert.equal(restored.snapshot().tagGroups[0].id, group.id);
  assert.deepEqual(fs.readdirSync(restored.files).sort(), fs.readdirSync(f.library.files).sort());
  for (const name of fs.readdirSync(f.library.files)) assert.deepEqual(read(path.join(restored.files, name)), read(path.join(f.library.files, name)));
  assert.deepEqual(read(f.library.manifest), original); assert.deepEqual(f.library.snapshot(), originalSnapshot);
  [active, trashed].forEach((file, index) => {
    assert.deepEqual(read(file.source), sourceBefore[index].bytes); assert.deepEqual(read(file.owned), sourceBefore[index].owned);
    assert.equal(fs.statSync(file.source).mtimeMs, sourceBefore[index].stat.mtimeMs);
  });
  assertBackupUntouched(f, created.id, before);
  restored.updateItems([active.item.id], { notes: 'restored only' });
  assert.equal(f.library.snapshot().items.find(item => item.id === active.item.id).notes, 'remember');
  const second = f.manager.restore(created.id); assert.notEqual(second.root, restored.root);
  assert.deepEqual(second.snapshot(), originalSnapshot);
  assert.deepEqual(new BackupManager(f.dataRoot).list(), [created]);
});

test('empty owned libraries are restorable and unfinished stages are never listed', t => {
  const f = fixture(t), backup = f.manager.create(f.library);
  fs.mkdirSync(path.join(f.manager.backups, `${crypto.randomUUID()}.part`));
  assert.equal(f.manager.list().length, 1);
  assert.equal(backup.fileCount, 0); assert.deepEqual(f.manager.restore(backup.id).snapshot(), f.library.snapshot());
});

test('create requires an app Library inside the selected data root', t => {
  const f = fixture(t), outside = new Library(path.join(f.root, 'separate-library'));
  const before = read(outside.manifest);
  assert.throws(() => f.manager.create(outside), /owned Library/);
  assert.throws(() => f.manager.create({ root: f.library.root, manifest: f.library.manifest, files: f.library.files }), /owned Library/);
  assert.deepEqual(read(outside.manifest), before); assert.deepEqual(f.manager.list(), []);
});

test('restoring an earlier snapshot keeps later edits and imports in the current library', t => {
  const f = fixture(t), first = f.add('first.txt'), backup = f.manager.create(f.library);
  f.library.updateItems([first.item.id], { notes: 'new current edit' }); f.add('later.txt');
  const current = read(f.library.manifest), restored = f.manager.restore(backup.id);
  assert.equal(restored.snapshot().items.length, 1); assert.equal(restored.snapshot().items[0].notes, '');
  assert.deepEqual(read(f.library.manifest), current); assert.equal(f.library.snapshot().items.length, 2);
  const restoredBackup = f.manager.create(restored); assert.equal(restoredBackup.valid, true);
  assert.deepEqual(f.manager.restore(restoredBackup.id).snapshot(), restored.snapshot());
});

for (const corruption of ['truncated-asset', 'changed-asset', 'missing-asset', 'changed-manifest', 'missing-manifest', 'invalid-json']) {
  test(`restore refuses ${corruption} and leaves current library and damaged backup unchanged`, t => {
    const f = fixture(t), file = f.add('reference.txt', 'reference bytes'), backup = f.manager.create(f.library);
    const root = backupRoot(f, backup.id), asset = path.join(root, 'files', file.item.fileName), manifest = path.join(root, 'library.json');
    if (corruption === 'truncated-asset') fs.writeFileSync(asset, 'ref');
    if (corruption === 'changed-asset') fs.writeFileSync(asset, 'different bytes');
    if (corruption === 'missing-asset') fs.unlinkSync(asset);
    if (corruption === 'changed-manifest') fs.appendFileSync(manifest, ' ');
    if (corruption === 'missing-manifest') fs.unlinkSync(manifest);
    if (corruption === 'invalid-json') fs.writeFileSync(backupJSON(f, backup.id), '{broken');
    const currentBefore = read(f.library.manifest), sourceBefore = read(file.source);
    const damagedBefore = fs.readdirSync(root).filter(name => name !== 'files').map(name => [name, read(path.join(root, name))]);
    assert.throws(() => f.manager.restore(backup.id));
    assert.equal(f.manager.list()[0].valid, false);
    assert.deepEqual(read(f.library.manifest), currentBefore); assert.deepEqual(read(file.source), sourceBefore);
    for (const [name, bytes] of damagedBefore) assert.deepEqual(read(path.join(root, name)), bytes);
    assert.deepEqual(fs.readdirSync(f.manager.restoredLibraries), ['.owner.json']);
  });
}

test('inventory corruption, missing record, duplicate paths, and traversal are rejected before restoration', t => {
  const f = fixture(t), file = f.add('reference.txt'), original = read(f.library.manifest);
  const attacks = [
    metadata => { metadata.files[1].path = '../outside.txt'; },
    metadata => { metadata.files[1].path = 'files/../../outside.txt'; },
    metadata => { metadata.files[1].path = 'files\\outside.txt'; },
    metadata => { metadata.files[1].path = 'files/C:outside.txt'; },
    metadata => { metadata.files[1].path = 'C:/outside.txt'; },
    metadata => { metadata.files[1].path = 'files/CON.txt'; },
    metadata => { metadata.files.push({ ...metadata.files[1] }); },
    metadata => { metadata.files.pop(); },
    metadata => { metadata.totalBytes++; },
    metadata => { metadata.itemCount++; },
    metadata => { metadata.ownerId = crypto.randomUUID(); },
    metadata => { metadata.sourceRoot = path.join(f.root, 'outside'); },
    metadata => { metadata.backupRoot = path.join(f.root, 'outside'); },
    metadata => { metadata.application = 'another-app'; },
  ];
  for (const attack of attacks) {
    const backup = f.manager.create(f.library); changeJSON(backupJSON(f, backup.id), attack);
    assert.throws(() => f.manager.restore(backup.id));
    assert.deepEqual(read(f.library.manifest), original); assert.deepEqual(read(file.source), Buffer.from('reference.txt'));
  }
  for (const id of ['..', '../library', `${crypto.randomUUID()}/../library`, 'C:\\outside', '', null]) assert.throws(() => f.manager.restore(id), /ID/);
  assert.equal(fs.existsSync(path.join(f.root, 'outside')), false);
  assert.deepEqual(fs.readdirSync(f.manager.restoredLibraries), ['.owner.json']);
});

test('self-consistent backup metadata cannot authorize an invalid library path or foreign manifest', t => {
  const f = fixture(t); f.add('reference.txt');
  for (const mutate of [state => { state.items[0].fileName = '../outside.txt'; }, state => { state.application = 'foreign'; }, state => { state.root = 'C:/Program Files/Eagle'; }]) {
    const backup = f.manager.create(f.library), manifest = path.join(backupRoot(f, backup.id), 'library.json');
    changeJSON(manifest, mutate);
    const bytes = read(manifest);
    changeJSON(backupJSON(f, backup.id), metadata => {
      const record = metadata.files.find(file => file.path === 'library.json');
      metadata.totalBytes += bytes.length - record.size; record.size = bytes.length; record.sha256 = digest(bytes);
    });
    assert.throws(() => f.manager.restore(backup.id), /path|record|identity|protected/i);
  }
});

test('backup creation refuses missing, altered, and nested owned assets without modifying the library', t => {
  const f = fixture(t), file = f.add('reference.txt', 'expected'), original = read(f.library.manifest);
  fs.writeFileSync(file.owned, 'altered');
  assert.throws(() => f.manager.create(f.library), /hash|size/);
  assert.deepEqual(read(f.library.manifest), original); assert.deepEqual(read(file.source), Buffer.from('expected'));
  assert.deepEqual(f.manager.list(), []); assert.deepEqual(fs.readdirSync(f.manager.backups), ['.owner.json']);
  fs.unlinkSync(file.owned); assert.throws(() => f.manager.create(f.library), /missing/);
  fs.writeFileSync(file.owned, 'expected'); fs.mkdirSync(path.join(f.library.files, 'nested'));
  assert.throws(() => f.manager.create(f.library), /ordinary file/);
  assert.deepEqual(read(f.library.manifest), original); assert.deepEqual(f.manager.list(), []);
});

test('hard-linked source assets and backup payloads are refused', t => {
  const f = fixture(t), file = f.add('reference.txt'), external = path.join(f.sources, 'external.txt');
  fs.writeFileSync(external, 'reference.txt'); fs.unlinkSync(file.owned);
  try { fs.linkSync(external, file.owned); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) return t.skip('OS denied hard-link fixture creation.'); throw error; }
  assert.throws(() => f.manager.create(f.library), /Hard.link/);
  assert.deepEqual(read(external), Buffer.from('reference.txt'));
  fs.unlinkSync(file.owned); fs.writeFileSync(file.owned, 'reference.txt');
  const backup = f.manager.create(f.library), asset = path.join(backupRoot(f, backup.id), 'files', file.item.fileName);
  fs.unlinkSync(asset); fs.linkSync(external, asset);
  assert.throws(() => f.manager.restore(backup.id), /Hard.link/);
  assert.equal(f.manager.list()[0].valid, false); assert.deepEqual(read(external), Buffer.from('reference.txt'));
});

test('junction/symlink roots and payloads are refused without following external files', t => {
  const f = fixture(t), file = f.add('reference.txt'), backup = f.manager.create(f.library);
  const external = path.join(f.root, 'outside'); fs.mkdirSync(external); fs.writeFileSync(path.join(external, 'keep.txt'), 'keep');
  const linkedData = path.join(f.root, 'linked-data');
  try { fs.symlinkSync(f.dataRoot, linkedData, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) return t.skip('OS denied symbolic-link fixture creation.'); throw error; }
  assert.throws(() => new BackupManager(linkedData), /link|reparse/i);
  const assets = path.join(backupRoot(f, backup.id), 'files');
  fs.unlinkSync(path.join(assets, file.item.fileName)); fs.rmdirSync(assets);
  fs.symlinkSync(external, assets, process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => f.manager.restore(backup.id), /link|reparse/i); assert.equal(f.manager.list()[0].valid, false);
  assert.deepEqual(read(path.join(external, 'keep.txt')), Buffer.from('keep')); assert.deepEqual(fs.readdirSync(external), ['keep.txt']);
});

test('storage ownership, replaced directories, and nonempty unowned storage are rejected', t => {
  const f = fixture(t); f.add('reference.txt'); f.manager.create(f.library);
  const marker = path.join(f.manager.backups, '.owner.json'), before = read(marker);
  changeJSON(marker, value => { value.root = path.join(f.root, 'another-root'); });
  assert.throws(() => f.manager.list(), /ownership/); assert.throws(() => new BackupManager(f.dataRoot), /ownership|identity/);
  fs.writeFileSync(marker, before);
  const moved = path.join(f.dataRoot, 'previous-backups'); fs.renameSync(f.manager.backups, moved); fs.mkdirSync(f.manager.backups);
  fs.writeFileSync(path.join(f.manager.backups, '.owner.json'), before);
  assert.throws(() => f.manager.list(), /identity/);
  const unowned = path.join(f.root, 'unowned'); fs.mkdirSync(unowned); fs.mkdirSync(path.join(unowned, 'backups'));
  fs.writeFileSync(path.join(unowned, 'backups', 'keep.txt'), 'keep');
  assert.throws(() => new BackupManager(unowned), /cannot be adopted/);
  assert.deepEqual(read(path.join(unowned, 'backups', 'keep.txt')), Buffer.from('keep'));
  assert.throws(() => new BackupManager(path.join(f.root, 'existing.library')), /protected/);
  assert.equal(fs.existsSync(path.join(f.root, 'existing.library')), false);
});

test('failed publish cleans only its new restoration and preserves backup/current library', t => {
  const f = fixture(t); f.add('reference.txt');
  const backup = f.manager.create(f.library), before = backupState(f, backup.id), current = read(f.library.manifest);
  const originalRename = fs.renameSync;
  fs.renameSync = (source, destination) => {
    if (path.dirname(source) === f.manager.restoredLibraries && source.endsWith('.part')) throw new Error('Fixture publish failure');
    return originalRename(source, destination);
  };
  try { assert.throws(() => f.manager.restore(backup.id), /Fixture publish failure/); }
  finally { fs.renameSync = originalRename; }
  assert.deepEqual(fs.readdirSync(f.manager.restoredLibraries), ['.owner.json']);
  assertBackupUntouched(f, backup.id, before); assert.deepEqual(read(f.library.manifest), current);
  assert.equal(f.manager.list()[0].valid, true);
});

test('post-publish validation failure removes only the failed new clone', t => {
  const f = fixture(t); f.add('reference.txt');
  const backup = f.manager.create(f.library), before = backupState(f, backup.id), current = read(f.library.manifest);
  const originalRename = fs.renameSync;
  fs.renameSync = (source, destination) => {
    originalRename(source, destination);
    if (path.dirname(source) === f.manager.restoredLibraries && source.endsWith('.part')) {
      changeJSON(path.join(destination, 'library.json'), state => { state.application = 'fixture-invalid'; });
    }
  };
  try { assert.throws(() => f.manager.restore(backup.id), /identity/); }
  finally { fs.renameSync = originalRename; }
  assert.deepEqual(fs.readdirSync(f.manager.restoredLibraries), ['.owner.json']);
  assertBackupUntouched(f, backup.id, before); assert.deepEqual(read(f.library.manifest), current);
});
