'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Library } = require('../src/store.cjs');
const { importFolder } = require('../src/folder-import.cjs');

function fixture(t) {
  const base = path.resolve(__dirname, '../work/test-fixtures'); fs.mkdirSync(base, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(base, 'eagle-replica-folder-import-'));
  const sources = path.join(temporary, 'Source collection'); fs.mkdirSync(sources);
  const library = new Library(path.join(temporary, 'owned-library'));
  t.after(() => {
    library.close();
    const resolved = path.resolve(temporary);
    assert.ok(resolved.startsWith(`${base}${path.sep}eagle-replica-folder-import-`));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return { temporary, sources, library, file(relative, bytes = relative) {
    const file = path.join(sources, relative); fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes); return file;
  } };
}

test('recursive import creates a new independent hierarchy, copies files and reports duplicates and executable skips', t => {
  const f = fixture(t);
  const inputs = [f.file('root.txt', 'first unique bytes'), f.file('Nested/second.txt', 'second unique bytes'), f.file('Nested/Deep/third.txt', 'third unique bytes'), f.file('Nested/duplicate.txt', 'first unique bytes'), f.file('Nested/run.exe', 'inert executable fixture')];
  fs.mkdirSync(path.join(f.sources, 'Empty'));
  const before = inputs.map(file => ({ bytes: fs.readFileSync(file), mtime: fs.statSync(file).mtimeMs }));
  const existing = f.library.createFolder({ name: 'Source collection' });
  const result = importFolder(f.library, f.sources);
  assert.equal(result.added.length, 3);
  assert.equal(result.duplicates.length, 1);
  assert.equal(result.skipped.length, 1); assert.match(result.skipped[0].reason, /Executable/);
  assert.equal(result.folders.length, 4);
  const byName = new Map(result.folders.map(folder => [folder.name, folder]));
  const root = byName.get('Source collection'), nested = byName.get('Nested');
  assert.notEqual(root.id, existing.id);
  assert.equal(root.parentId, null); assert.equal(nested.parentId, root.id);
  assert.equal(byName.get('Deep').parentId, nested.id);
  assert.equal(byName.get('Empty').parentId, root.id);
  assert.equal(f.library.query({ folderId: root.id }).length, 3);
  assert.equal(f.library.query({ folderId: existing.id }).length, 0);
  for (const item of result.added) assert.ok(fs.readFileSync(f.library.resolveItemFile(item.id)).length > 0);
  inputs.forEach((file, index) => {
    assert.deepEqual(fs.readFileSync(file), before[index].bytes);
    assert.equal(fs.statSync(file).mtimeMs, before[index].mtime);
  });
  assert.equal(JSON.stringify(f.library.snapshot()).includes(f.sources), false);
  const again = importFolder(f.library, f.sources);
  assert.equal(again.added.length, 0); assert.equal(again.duplicates.length, 4);
  assert.equal(again.folders.length, 4);
  assert.notEqual(again.folders[0].id, root.id);
  assert.equal(fs.readdirSync(f.library.files).length, 3);
});

test('protected roots and protected descendant directories are rejected before opening their contents', t => {
  const f = fixture(t), good = f.file('good.txt', 'visible own bytes');
  const protectedLibrary = path.join(f.sources, 'Original.library'); fs.mkdirSync(protectedLibrary);
  fs.writeFileSync(path.join(protectedLibrary, 'secret.txt'), 'protected fixture bytes');
  const eagle = path.join(f.sources, 'Program Files', 'Eagle'); fs.mkdirSync(eagle, { recursive: true });
  fs.writeFileSync(path.join(eagle, 'secret.txt'), 'protected program fixture bytes');
  const originalOpen = fs.opendirSync;
  let forbiddenOpens = 0;
  fs.opendirSync = (directory, ...args) => {
    if ([protectedLibrary, eagle, 'C:\\Program Files\\Eagle'].includes(directory)) { forbiddenOpens++; throw new Error('Forbidden target was opened.'); }
    return originalOpen(directory, ...args);
  };
  let result;
  try {
    assert.throws(() => importFolder(f.library, protectedLibrary), /protected/);
    assert.throws(() => importFolder(f.library, 'C:\\Program Files\\Eagle'), /protected/);
    result = importFolder(f.library, f.sources);
  } finally { fs.opendirSync = originalOpen; }
  assert.equal(forbiddenOpens, 0);
  assert.equal(result.added.length, 1);
  assert.equal(result.skipped.length, 2);
  assert.ok(result.skipped.every(entry => /protected/.test(entry.reason)));
  assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(result.added[0].id)), fs.readFileSync(good));
  assert.equal(result.folders.some(folder => ['Original.library', 'Eagle'].includes(folder.name)), false);
  assert.equal(fs.readFileSync(path.join(protectedLibrary, 'secret.txt'), 'utf8'), 'protected fixture bytes');
});

test('junction roots and linked descendants are refused without traversing or changing their targets', t => {
  const f = fixture(t), target = path.join(f.temporary, 'independent-target'); fs.mkdirSync(target);
  const sentinel = path.join(target, 'sentinel.txt'); fs.writeFileSync(sentinel, 'do not follow this fixture link');
  const link = path.join(f.sources, 'linked');
  try { fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) return t.skip('OS did not permit a fixture symlink.'); throw error; }
  f.file('safe.txt', 'safe real bytes');
  const before = fs.readFileSync(sentinel), mtime = fs.statSync(sentinel).mtimeMs;
  const originalOpen = fs.opendirSync;
  let linkedOpens = 0;
  fs.opendirSync = (directory, ...args) => {
    if (directory === link || directory === target) { linkedOpens++; throw new Error('Linked target was opened.'); }
    return originalOpen(directory, ...args);
  };
  let result;
  try {
    assert.throws(() => importFolder(f.library, link), /links|reparse/);
    result = importFolder(f.library, f.sources);
  } finally { fs.opendirSync = originalOpen; }
  assert.equal(linkedOpens, 0);
  assert.equal(result.added.length, 1); assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0].reason, /links|reparse/);
  assert.equal(result.folders.some(folder => folder.name === 'linked'), false);
  assert.deepEqual(fs.readFileSync(sentinel), before); assert.equal(fs.statSync(sentinel).mtimeMs, mtime);
});

test('file, directory, depth and entry-work limits fail in preflight without metadata, asset or history changes', t => {
  const f = fixture(t);
  f.file('one.txt', 'same source bytes'); f.file('two.txt', 'same source bytes');
  f.file('Nested/Deep/file.txt', 'third source bytes');
  const before = f.library.snapshot(), manifest = fs.readFileSync(f.library.manifest), history = f.library.getHistoryInfo();
  let writes = 0;
  const originalCreate = f.library.createFolder.bind(f.library);
  f.library.createFolder = (...args) => { writes++; return originalCreate(...args); };
  for (const options of [{ maxFiles: 1 }, { maxDirectories: 1 }, { maxDepth: 0 }, { maxDirectories: 0 }]) {
    assert.throws(() => importFolder(f.library, f.sources, options), error => {
      assert.equal(error.code, 'FOLDER_IMPORT_LIMIT'); assert.equal(error.phase, 'preflight');
      assert.deepEqual(error.partialResult.added, []); assert.deepEqual(error.partialResult.folders, []);
      return true;
    });
    assert.deepEqual(f.library.snapshot(), before);
    assert.deepEqual(fs.readFileSync(f.library.manifest), manifest);
    assert.deepEqual(f.library.getHistoryInfo(), history);
    assert.deepEqual(fs.readdirSync(f.library.files), []);
  }
  assert.equal(writes, 0);
  const blockedOnly = path.join(f.temporary, 'blocked-only'); fs.mkdirSync(blockedOnly);
  for (let index = 0; index < 3; index++) fs.mkdirSync(path.join(blockedOnly, `blocked${index}.library`));
  assert.throws(() => importFolder(f.library, blockedOnly, { maxFiles: 0, maxDirectories: 1 }), /walk entries/);
  assert.equal(writes, 0);
});

test('the destination library cannot be selected or traversed as a source subtree', t => {
  const f = fixture(t); f.file('reference.txt', 'independent reference');
  assert.throws(() => importFolder(f.library, f.library.root), /destination library/);
  assert.throws(() => importFolder(f.library, f.library.files), /destination library/);
  const originalOpen = fs.opendirSync;
  let destinationOpens = 0;
  fs.opendirSync = (directory, ...args) => {
    if (directory === f.library.root) { destinationOpens++; throw new Error('Destination was traversed.'); }
    return originalOpen(directory, ...args);
  };
  let result;
  try { result = importFolder(f.library, f.temporary); }
  finally { fs.opendirSync = originalOpen; }
  assert.equal(destinationOpens, 0);
  assert.equal(result.added.length, 1);
  assert.equal(result.skipped.some(entry => entry.path === f.library.root), true);
  assert.equal(result.folders.some(folder => folder.name === 'owned-library'), false);
});

test('a later manifest failure reports actual completed files and folders instead of claiming whole-operation rollback', t => {
  const f = fixture(t), rootFile = f.file('root.txt', 'completed root bytes'), childFile = f.file('Nested/child.txt', 'failed batch bytes');
  const rename = fs.renameSync;
  let commits = 0, failure;
  fs.renameSync = (from, to) => {
    if (to === f.library.manifest && ++commits === 4) throw new Error('fixture manifest failure');
    return rename(from, to);
  };
  try { importFolder(f.library, f.sources); }
  catch (error) { failure = error; }
  finally { fs.renameSync = rename; }
  assert.ok(failure);
  assert.equal(failure.code, 'FOLDER_IMPORT_PARTIAL'); assert.equal(failure.phase, 'write');
  assert.match(failure.message, /1 added files and 2 created folders/);
  const result = failure.partialResult;
  assert.equal(result.added.length, 1); assert.equal(result.folders.length, 2);
  assert.equal(result.skipped.some(entry => entry.path === childFile && /Not imported/.test(entry.reason)), true);
  assert.equal(f.library.snapshot().items.length, 1); assert.equal(f.library.snapshot().folders.length, 2);
  assert.equal(fs.readdirSync(f.library.files).length, 1);
  assert.equal(fs.readFileSync(f.library.resolveItemFile(result.added[0].id), 'utf8'), 'completed root bytes');
  assert.equal(fs.readFileSync(rootFile, 'utf8'), 'completed root bytes');
  assert.equal(fs.readFileSync(childFile, 'utf8'), 'failed batch bytes');
  result.added[0].name = 'external result mutation';
  assert.equal(f.library.snapshot().items[0].name, 'root');
});

test('folder-name validation is delegated to the store and invalid input or options perform no writes', t => {
  const f = fixture(t), file = f.file('file.txt');
  for (const options of [{ maxFiles: -1 }, { maxDirectories: Infinity }, { maxDepth: '32' }, { maxFiles: Number.MAX_SAFE_INTEGER, maxDirectories: 1 }, { arbitrary: true }, null]) assert.throws(() => importFolder(f.library, f.sources, options));
  assert.throws(() => importFolder(f.library, file), /directory/);
  assert.deepEqual(f.library.snapshot().items, []); assert.deepEqual(f.library.snapshot().folders, []);
  fs.mkdirSync(path.join(f.sources, '   '));
  let failure;
  try { importFolder(f.library, f.sources); } catch (error) { failure = error; }
  assert.equal(failure.code, 'FOLDER_IMPORT_PARTIAL');
  assert.match(failure.cause.message, /Folder name/);
  assert.equal(failure.partialResult.added.length, 1); assert.equal(failure.partialResult.folders.length, 1);
  assert.equal(f.library.snapshot().items.length, 1);
});
