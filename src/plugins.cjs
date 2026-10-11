'use strict';

// Nest-only declarative actions. Plugin files are data, never executable modules.
const fs = require('node:fs');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const { Library, assertSafePath } = require('./store.cjs');

const MAX_BYTES = 256 * 1024;
const MAX_PLUGINS = 200;
const MAX_COMMANDS = 100;
const ID = /^[a-z0-9-]{1,64}$/;
const ITEM_ID = /^[a-zA-Z0-9-]{1,80}$/;
const clone = value => JSON.parse(JSON.stringify(value));
const identity = stat => `${stat.dev}:${stat.ino}`;
const normalized = value => path.resolve(value).replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();

function object(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) throw new Error(`Invalid ${label} properties.`);
  return value;
}

function text(value, label, maximum, empty = false) {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  const result = value.trim();
  if ((!empty && !result) || result.length > maximum || /[\u0000-\u001f\u007f]/.test(value)) throw new Error(`${label} is empty, too long, or contains control characters.`);
  return result;
}

function identifier(value, label) {
  if (typeof value !== 'string' || !ID.test(value)) throw new Error(`${label} must use 1–64 lowercase letters, digits, or hyphens.`);
  return value;
}

function tags(value) {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new Error('Plugin tags must contain 1–100 names.');
  const seen = new Set();
  return value.map(tag => text(tag, 'Tag', 128)).filter(tag => {
    const key = tag.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

function ordinary(candidate, kind) {
  const resolved = assertSafePath(candidate), stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink() || (kind === 'directory' ? !stat.isDirectory() : !stat.isFile())) throw new Error(`Plugin ${kind} must be an ordinary path without links.`);
  if (kind === 'file' && stat.nlink !== 1) throw new Error('Hard-linked plugin files are not allowed.');
  if (normalized(fs.realpathSync(resolved)) !== normalized(resolved)) throw new Error('Redirected plugin paths are not allowed.');
  return stat;
}

function readManifest(file, guard) {
  guard();
  const before = ordinary(file, 'file');
  if (!before.size || before.size > MAX_BYTES) throw new Error('Plugin JSON must be non-empty UTF-8 data of at most 256 KiB.');
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.nlink !== 1 || identity(before) !== identity(opened) || opened.size > MAX_BYTES) throw new Error('Plugin file identity changed during access.');
    const bytes = Buffer.alloc(MAX_BYTES + 1);
    let count = 0, read;
    while (count < bytes.length && (read = fs.readSync(descriptor, bytes, count, bytes.length - count, null))) count += read;
    if (count !== opened.size || count > MAX_BYTES) throw new Error('Plugin file changed or exceeds the 256 KiB limit.');
    guard();
    const after = fs.fstatSync(descriptor), current = ordinary(file, 'file');
    if (identity(current) !== identity(opened) || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs || current.size !== after.size || current.mtimeMs !== after.mtimeMs || current.ctimeMs !== after.ctimeMs) throw new Error('Plugin file changed during access.');
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, count)));
  } finally { fs.closeSync(descriptor); }
}

function smartFolder(value) {
  object(value, ['name', 'rules', 'parentId'], 'smart folder');
  const name = text(value.name, 'Smart folder name', 255), parentId = value.parentId ?? null;
  if (parentId !== null && (typeof parentId !== 'string' || !ITEM_ID.test(parentId))) throw new Error('Smart folder parent must be a valid folder ID or null.');
  // Use the store's complete grammar, bounds and value validation. Folder IDs
  // are structurally checked here; their existence is checked in the active
  // Library at execution, so listing does not require a loaded library.
  const rules = Library.prototype._validatedSmartRules.call({ _folder: id => ({ id }) }, value.rules, {});
  return { name, rules, parentId };
}

function pluginManifest(value) {
  object(value, ['application', 'version', 'id', 'name', 'description', 'commands'], 'plugin');
  if (value.application !== 'nest-library-plugin' || value.version !== 1) throw new Error('Plugin application or version mismatch.');
  const id = identifier(value.id, 'Plugin ID'), name = text(value.name, 'Plugin name', 255), description = text(value.description ?? '', 'Plugin description', 2000, true);
  if (!Array.isArray(value.commands) || !value.commands.length || value.commands.length > MAX_COMMANDS) throw new Error('Plugin must contain 1–100 commands.');
  const seen = new Set();
  const commands = value.commands.map(command => {
    object(command, ['id', 'label', 'description', 'action', 'tags', 'folder'], 'command');
    const commandId = identifier(command.id, 'Command ID');
    if (seen.has(commandId)) throw new Error('Duplicate command ID.');
    seen.add(commandId);
    const base = { id: commandId, label: text(command.label, 'Command label', 255), description: text(command.description ?? '', 'Command description', 2000, true) };
    if (command.action === 'add-tags' && !Object.hasOwn(command, 'folder')) return { ...base, action: command.action, tags: tags(command.tags) };
    if (command.action === 'create-smart-folder' && !Object.hasOwn(command, 'tags')) return { ...base, action: command.action, folder: smartFolder(command.folder) };
    throw new Error('Only declarative add-tags or create-smart-folder actions are supported.');
  });
  return { id, name, description, commands };
}

class PluginManager {
  constructor(projectRoot, getLibrary) {
    if (typeof getLibrary !== 'function') throw new Error('PluginManager requires a getLibrary callback.');
    this.projectRoot = assertSafePath(projectRoot);
    this.projectIdentity = identity(ordinary(this.projectRoot, 'directory'));
    this.directory = path.join(this.projectRoot, 'plugins');
    this.getLibrary = getLibrary;
  }

  _projectGuard() {
    if (identity(ordinary(this.projectRoot, 'directory')) !== this.projectIdentity) throw new Error('Plugin project directory identity changed.');
  }

  _load() {
    const records = [], errors = [];
    const errorRecord = (file, error) => errors.push({ path: file, error: String(error.message || error).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 500) });
    try {
      this._projectGuard();
      let parent;
      try { parent = ordinary(this.directory, 'directory'); }
      catch (error) { if (error.code === 'ENOENT') return { records, errors }; throw error; }
      const parentIdentity = identity(parent);
      const parentGuard = () => {
        this._projectGuard();
        if (identity(ordinary(this.directory, 'directory')) !== parentIdentity) throw new Error('Plugin container identity changed.');
      };
      const entries = fs.readdirSync(this.directory, { withFileTypes: true }).filter(entry => entry.isDirectory() || entry.isSymbolicLink()).sort((left, right) => left.name.localeCompare(right.name, 'en'));
      if (entries.length > MAX_PLUGINS) throw new Error('Plugin container exceeds the 200-directory limit.');
      for (const entry of entries) {
        const directory = path.join(this.directory, entry.name), file = path.join(directory, 'plugin.json');
        try {
          parentGuard();
          const childIdentity = identity(ordinary(directory, 'directory'));
          const guard = () => {
            parentGuard();
            if (identity(ordinary(directory, 'directory')) !== childIdentity) throw new Error('Plugin directory identity changed.');
          };
          records.push({ path: file, value: pluginManifest(readManifest(file, guard)) });
        } catch (error) { errorRecord(file, error); }
      }
      parentGuard();
    } catch (error) { errorRecord(this.directory, error); return { records: [], errors }; }
    const counts = new Map();
    for (const record of records) counts.set(record.value.id, (counts.get(record.value.id) || 0) + 1);
    for (const record of records) if (counts.get(record.value.id) > 1) errorRecord(record.path, new Error(`Duplicate plugin ID: ${record.value.id}`));
    return { records: records.filter(record => counts.get(record.value.id) === 1), errors };
  }

  list() {
    const { records, errors } = this._load();
    return { plugins: records.map(({ value }) => ({ id: value.id, name: value.name, description: value.description, commands: value.commands.map(({ id, label, description }) => ({ id, label, description })) })), errors };
  }

  run(pluginId, commandId, context = { ids: [] }) {
    identifier(pluginId, 'Plugin ID'); identifier(commandId, 'Command ID');
    object(context, ['ids'], 'command context');
    const ids = context.ids ?? [];
    if (!Array.isArray(ids) || ids.length > 1000 || ids.some(id => typeof id !== 'string' || !ITEM_ID.test(id))) throw new Error('Plugin selection must contain at most 1000 valid item IDs.');
    const { records } = this._load(), plugin = records.find(record => record.value.id === pluginId)?.value;
    if (!plugin) throw new Error('Unknown or invalid plugin. Check the plugin list errors.');
    const command = plugin.commands.find(candidate => candidate.id === commandId);
    if (!command) throw new Error('Unknown plugin command.');
    const library = this.getLibrary();
    if (!(library instanceof Library)) throw new Error('An active Nest Library is required.');
    library._assertWritable();
    // Even a folder command validates any supplied selection through the store.
    if (ids.length) library._items(ids);
    const result = { pluginId, commandId, action: command.action };
    if (command.action === 'create-smart-folder') return { ...result, folder: library.createSmartFolder(clone(command.folder)) };

    // One store transaction preserves different current tags on every item,
    // rejects all invalid selections/tag limits before any metadata is written,
    // and participates in the same single-step undo history as other edits.
    const next = clone(library.state), selected = library._items(ids, next), updatedItemIds = [];
    const now = new Date().toISOString();
    for (const item of selected) {
      const union = [...item.tags], seen = new Set(union.map(tag => tag.toLowerCase()));
      for (const tag of command.tags) if (!seen.has(tag.toLowerCase())) { union.push(tag); seen.add(tag.toLowerCase()); }
      const patch = library._validatedPatch({ tags: union }, next);
      if (JSON.stringify(patch.tags) !== JSON.stringify(item.tags)) {
        item.tags = patch.tags; item.modifiedAt = now; updatedItemIds.push(item.id);
      }
    }
    if (updatedItemIds.length) library._commit(next);
    return { ...result, updatedItemIds, changedCount: updatedItemIds.length };
  }
}

module.exports = { PluginManager };
