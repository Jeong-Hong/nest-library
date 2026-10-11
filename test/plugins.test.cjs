'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Library } = require('../src/store.cjs');
const { PluginManager } = require('../src/plugins.cjs');

const definition = () => ({ application: 'nest-library-plugin', version: 1, id: 'example', name: 'Example', description: 'Metadata actions', commands: [
  { id: 'tag-reference', label: 'Reference', description: '', action: 'add-tags', tags: ['reference'] },
  { id: 'four-stars', label: 'Four stars', action: 'create-smart-folder', folder: { name: 'Four stars', rules: { field: 'rating', op: 'gte', value: 4 } } },
] });

function fixture(t) {
  const project = fs.realpathSync(path.join(__dirname, '..')), base = path.join(project, 'work', 'test-fixtures');
  fs.mkdirSync(base, { recursive: true });
  const root = fs.mkdtempSync(path.join(base, 'plugins-'));
  const library = new Library(path.join(root, 'library'));
  const manager = new PluginManager(root, () => library);
  t.after(() => {
    library.close();
    const resolved = path.resolve(root);
    assert.ok(resolved.startsWith(`${path.resolve(base)}${path.sep}plugins-`));
    assert.equal(fs.realpathSync(resolved), resolved);
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  const write = (value = definition(), folder = 'example') => {
    const directory = path.join(root, 'plugins', folder); fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, 'plugin.json'); fs.writeFileSync(file, `${JSON.stringify(value)}\n`); return file;
  };
  const add = (name, tags = []) => {
    const source = path.join(root, name); fs.writeFileSync(source, name);
    const result = library.importFiles([source], { tags }); assert.equal(result.added.length, 1); return { source, item: result.added[0] };
  };
  return { root, library, manager, write, add };
}

function unchanged(library, before) { assert.deepEqual(fs.readFileSync(library.manifest), before); }
function makeLink(t, kind, source, destination) {
  try {
    if (kind === 'hard') fs.linkSync(source, destination);
    else fs.symlinkSync(source, destination, kind === 'directory' && process.platform === 'win32' ? 'junction' : kind === 'directory' ? 'dir' : 'file');
    return true;
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) { t.skip(`Link fixture unavailable: ${error.code}`); return false; }
    throw error;
  }
}

test('listing is read-only, works without a library, and exposes labels rather than action data', t => {
  const f = fixture(t);
  assert.deepEqual(f.manager.list(), { plugins: [], errors: [] });
  assert.equal(fs.existsSync(path.join(f.root, 'plugins')), false);
  const file = f.write(), before = fs.readFileSync(file), manifestBefore = fs.readFileSync(f.library.manifest);
  const manager = new PluginManager(f.root, () => { throw new Error('Listing must not load a library'); });
  const listed = manager.list();
  assert.deepEqual(listed, { plugins: [{ id: 'example', name: 'Example', description: 'Metadata actions', commands: [
    { id: 'tag-reference', label: 'Reference', description: '' }, { id: 'four-stars', label: 'Four stars', description: '' },
  ] }], errors: [] });
  assert.deepEqual(fs.readFileSync(file), before); unchanged(f.library, manifestBefore);
});

test('add-tags preserves each item tags, writes one transaction, and leaves asset/source bytes unchanged', t => {
  const f = fixture(t), first = f.add('first.txt', ['Personal', 'Reference']), second = f.add('second.txt', ['Other']);
  const value = definition(); value.commands[0].tags = ['reference', 'New', 'new']; f.write(value);
  const before = f.library.snapshot(), revision = f.library.state.revision;
  const sources = [first, second].map(entry => fs.readFileSync(entry.source));
  const assets = [first, second].map(entry => fs.readFileSync(f.library.resolveItemFile(entry.item.id)));
  const result = f.manager.run('example', 'tag-reference', { ids: [first.item.id, second.item.id, first.item.id] });
  assert.deepEqual(result, { pluginId: 'example', commandId: 'tag-reference', action: 'add-tags', updatedItemIds: [first.item.id, second.item.id], changedCount: 2 });
  assert.equal(f.library.state.revision, revision + 1);
  assert.deepEqual(f.library.getItem(first.item.id).tags, ['Personal', 'Reference', 'New']);
  assert.deepEqual(f.library.getItem(second.item.id).tags, ['Other', 'reference', 'New']);
  for (const [index, entry] of [first, second].entries()) {
    assert.deepEqual(fs.readFileSync(entry.source), sources[index]); assert.deepEqual(fs.readFileSync(f.library.resolveItemFile(entry.item.id)), assets[index]);
  }
  f.library.undoMetadata();
  const withoutEditTime = snapshot => ({ ...snapshot, items: snapshot.items.map(({ modifiedAt, ...item }) => item) });
  assert.deepEqual(withoutEditTime(f.library.snapshot()), withoutEditTime(before));
});

test('already present tags are a no-op and do not add an undo revision', t => {
  const f = fixture(t), item = f.add('present.txt', ['Reference']); f.write();
  const before = fs.readFileSync(f.library.manifest), revision = f.library.state.revision;
  assert.equal(f.manager.run('example', 'tag-reference', { ids: [item.item.id] }).changedCount, 0);
  assert.equal(f.library.state.revision, revision); unchanged(f.library, before);
});

test('all IDs and final tag bounds are validated before any item changes', t => {
  const f = fixture(t), first = f.add('first.txt', ['Personal']), full = f.add('full.txt', Array.from({ length: 200 }, (_, index) => `tag-${index}`)); f.write();
  const before = fs.readFileSync(f.library.manifest);
  assert.throws(() => f.manager.run('example', 'tag-reference', { ids: [first.item.id, 'missing-id'] }), /Unknown item/); unchanged(f.library, before);
  assert.throws(() => f.manager.run('example', 'tag-reference', { ids: [first.item.id, full.item.id] }), /at most 200/); unchanged(f.library, before);
  for (const ids of [[], ['../outside'], [7], Array(1001).fill(first.item.id)]) {
    assert.throws(() => f.manager.run('example', 'tag-reference', { ids }), /Select at least|selection/); unchanged(f.library, before);
  }
});

test('smart-folder commands use store grammar and reference validation, and preserve existing metadata', t => {
  const f = fixture(t), first = f.add('first.txt'), second = f.add('second.txt'); f.write();
  f.library.updateItems([first.item.id], { rating: 4 }); f.library.updateItems([second.item.id], { rating: 3 });
  const items = f.library.snapshot().items;
  const result = f.manager.run('example', 'four-stars', { ids: [] });
  assert.equal(result.action, 'create-smart-folder'); assert.equal(result.folder.name, 'Four stars');
  assert.deepEqual(f.library.query({ smartFolderId: result.folder.id }).map(item => item.id), [first.item.id]);
  assert.deepEqual(f.library.snapshot().items, items);
  const value = definition(); value.commands[1].folder.parentId = result.folder.id;
  value.commands[1].folder.rules = { all: [{ not: { field: 'name', op: 'contains', value: 'second' } }, { field: 'rating', op: 'gte', value: 1 }] };
  f.write(value); const child = f.manager.run('example', 'four-stars').folder;
  assert.equal(child.parentId, result.folder.id);
  value.commands[1].folder.rules = { field: 'folders', op: 'contains', value: 'missing-folder' }; f.write(value);
  assert.equal(f.manager.list().plugins.length, 1);
  const before = fs.readFileSync(f.library.manifest);
  assert.throws(() => f.manager.run('example', 'four-stars'), /Unknown folder/); unchanged(f.library, before);
  value.commands[1].folder.rules = { field: 'rating', op: 'gte', value: 4 }; value.commands[1].folder.parentId = 'missing-parent'; f.write(value);
  assert.throws(() => f.manager.run('example', 'four-stars'), /Unknown smart folder/); unchanged(f.library, before);
  assert.throws(() => f.manager.run('example', 'four-stars', { ids: ['missing-id'] }), /Unknown item/); unchanged(f.library, before);
});

test('execution reloads plugin JSON and follows the currently active library callback', t => {
  const f = fixture(t), item = f.add('first.txt'); f.write();
  const second = new Library(path.join(f.root, 'restored-library')); t.after(() => second.close());
  const source = path.join(f.root, 'second.txt'); fs.writeFileSync(source, 'second'); const secondId = second.importFiles([source]).added[0].id;
  let active = f.library; const manager = new PluginManager(f.root, () => active);
  manager.run('example', 'tag-reference', { ids: [item.item.id] });
  active = second; const value = definition(); value.commands[0].tags = ['changed']; f.write(value);
  manager.run('example', 'tag-reference', { ids: [secondId] });
  assert.deepEqual(second.getItem(secondId).tags, ['changed']); assert.deepEqual(f.library.getItem(item.item.id).tags, ['reference']);
  value.commands[0].action = 'javascript'; f.write(value);
  const before = fs.readFileSync(second.manifest);
  assert.throws(() => manager.run('example', 'tag-reference', { ids: [secondId] }), /Unknown or invalid plugin/); unchanged(second, before); second.close();
});

test('malformed, oversized and non-UTF8 JSON produce bounded list errors without reading executable files', t => {
  const f = fixture(t); f.write();
  fs.writeFileSync(f.write(definition(), 'malformed'), '{broken');
  fs.writeFileSync(f.write(definition(), 'oversized'), Buffer.alloc(256 * 1024 + 1, 32));
  fs.writeFileSync(f.write(definition(), 'encoding'), Buffer.from([0xff, 0xfe]));
  fs.writeFileSync(path.join(f.root, 'plugins', 'ignored.js'), 'throw new Error("must never run")');
  const result = f.manager.list();
  assert.equal(result.plugins.length, 1); assert.equal(result.errors.length, 3);
  assert.ok(result.errors.some(error => /256 KiB/.test(error.error)));
  assert.ok(result.errors.every(error => error.path.endsWith('plugin.json') && error.error.length <= 500));
});

test('unsupported executable/network/file actions and invalid schemas never appear as runnable plugins', t => {
  const f = fixture(t), mutations = [
    value => { value.application = 'eagle'; }, value => { value.version = 2; }, value => { value.id = '../escape'; },
    value => { value.name = 'x'.repeat(256); }, value => { value.description = 'x'.repeat(2001); },
    value => { value.source = 'action.js'; }, value => { value.commands[0].action = 'fetch'; },
    value => { value.commands[0].code = 'process.exit()'; }, value => { value.commands[0].folder = {}; },
    value => { value.commands[0].tags = Array(101).fill('tag'); }, value => { value.commands[0].tags = ['\u0000']; },
    value => { value.commands[1].folder.filePath = '../library.json'; },
    value => { value.commands[1].folder.rules = { field: 'unknown', op: 'equals', value: 1 }; },
    value => { value.commands[1].folder.rules = { field: 'rating', op: 'gte', value: 6 }; },
    value => { value.commands[1].id = value.commands[0].id; }, value => { value.commands = []; },
  ];
  mutations.forEach((mutate, index) => { const value = definition(); mutate(value); f.write(value, `invalid-${index}`); });
  assert.equal(f.manager.list().plugins.length, 0); assert.equal(f.manager.list().errors.length, mutations.length);
  const before = fs.readFileSync(f.library.manifest);
  assert.throws(() => f.manager.run('example', 'tag-reference', { ids: [] }), /Unknown or invalid plugin/); unchanged(f.library, before);
});

test('duplicate plugin IDs reject every ambiguous candidate while valid plugins remain usable', t => {
  const f = fixture(t); f.write(); f.write(definition(), 'duplicate');
  const independent = definition(); independent.id = 'independent'; f.write(independent, 'independent');
  const result = f.manager.list();
  assert.deepEqual(result.plugins.map(plugin => plugin.id), ['independent']); assert.equal(result.errors.length, 2);
  assert.ok(result.errors.every(error => /Duplicate plugin ID/.test(error.error)));
  assert.throws(() => f.manager.run('example', 'four-stars'), /Unknown or invalid plugin/);
});

test('invalid commands, contexts and inactive libraries cannot mutate metadata', t => {
  const f = fixture(t); f.write(); const before = fs.readFileSync(f.library.manifest);
  for (const call of [
    () => f.manager.run('../escape', 'four-stars'), () => f.manager.run('example', 'missing'),
    () => f.manager.run('example', 'four-stars', { url: 'https://example.com' }),
    () => new PluginManager(f.root, () => null).run('example', 'four-stars'),
  ]) { assert.throws(call); unchanged(f.library, before); }
});

test('hard-linked plugin manifests are rejected', t => {
  const f = fixture(t), file = f.write(), outside = path.join(f.root, 'hardlink.json');
  if (!makeLink(t, 'hard', file, outside)) return;
  const result = f.manager.list(); assert.equal(result.plugins.length, 0); assert.match(result.errors[0].error, /Hard-linked/);
  assert.deepEqual(fs.readFileSync(outside), fs.readFileSync(file));
});

test('symlink plugin file is rejected without following its target', t => {
  const f = fixture(t), file = f.write(), outside = path.join(f.root, 'target.json');
  fs.renameSync(file, outside);
  if (!makeLink(t, 'file', outside, file)) return;
  const result = f.manager.list(); assert.equal(result.plugins.length, 0); assert.match(result.errors[0].error, /links|junction|reparse/i);
  assert.equal(JSON.parse(fs.readFileSync(outside, 'utf8')).id, 'example');
});

test('symlink plugin directory and container are rejected', t => {
  const f = fixture(t), target = path.join(f.root, 'target'); fs.mkdirSync(target); fs.writeFileSync(path.join(target, 'plugin.json'), JSON.stringify(definition()));
  const container = path.join(f.root, 'plugins'); fs.mkdirSync(container);
  if (!makeLink(t, 'directory', target, path.join(container, 'linked'))) return;
  let result = f.manager.list(); assert.equal(result.plugins.length, 0); assert.match(result.errors[0].error, /links|junction|reparse/i);
  fs.unlinkSync(path.join(container, 'linked')); fs.rmdirSync(container);
  if (!makeLink(t, 'directory', target, container)) return;
  result = f.manager.list(); assert.equal(result.plugins.length, 0); assert.match(result.errors[0].error, /links|junction|reparse/i);
});

test('redirected project ancestors and a replaced project root cannot be used', t => {
  const f = fixture(t), target = path.join(f.root, 'target'); fs.mkdirSync(target); fs.mkdirSync(path.join(target, 'project'));
  const ancestor = path.join(f.root, 'ancestor');
  if (!makeLink(t, 'directory', target, ancestor)) return;
  assert.throws(() => new PluginManager(path.join(ancestor, 'project'), () => f.library), /links|junction|reparse/i);
  fs.unlinkSync(ancestor);
  const project = path.join(f.root, 'project'); fs.mkdirSync(project);
  const manager = new PluginManager(project, () => f.library);
  fs.renameSync(project, path.join(f.root, 'old-project')); fs.mkdirSync(project);
  const result = manager.list(); assert.equal(result.plugins.length, 0); assert.match(result.errors[0].error, /identity changed/);
});

test('file replacement during a bounded read rejects the snapshot', t => {
  const f = fixture(t), file = f.write(), original = fs.readSync;
  let changed = false;
  fs.readSync = (...args) => {
    const result = original(...args);
    if (!changed && result > 0) { changed = true; fs.appendFileSync(file, ' '); }
    return result;
  };
  let result;
  try { result = f.manager.list(); } finally { fs.readSync = original; }
  assert.equal(result.plugins.length, 0); assert.equal(result.errors.length, 1); assert.match(result.errors[0].error, /changed/);
});

test('the shipped example uses the supported schema and provides both requested actions', t => {
  const f = fixture(t), value = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plugins', 'example', 'plugin.json'), 'utf8')); f.write(value);
  const item = f.add('example.txt'); f.library.updateItems([item.item.id], { rating: 5 });
  assert.equal(f.manager.list().plugins.length, 1);
  f.manager.run(value.id, 'tag-reference', { ids: [item.item.id] }); assert.deepEqual(f.library.getItem(item.item.id).tags, ['reference']);
  const smart = f.manager.run(value.id, 'four-stars', { ids: [] }).folder;
  assert.equal(f.library.query({ smartFolderId: smart.id }).length, 1);
});
