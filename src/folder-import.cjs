'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { assertSafePath } = require('./store.cjs');

const emptyResult = () => ({ added: [], duplicates: [], skipped: [], folders: [] });
const copy = value => JSON.parse(JSON.stringify(value));
const comparablePath = value => {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
};
const inside = (candidate, root) => {
  const relative = path.relative(comparablePath(root), comparablePath(candidate));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
};

function importFolder(library, directory, options = {}) {
  if (!library || typeof library.root !== 'string' || typeof library.createFolder !== 'function' || typeof library.importFiles !== 'function') throw new Error('A library instance is required.');
  if (!options || typeof options !== 'object' || Array.isArray(options) || Object.keys(options).some(key => !['maxFiles', 'maxDirectories', 'maxDepth'].includes(key))) throw new Error('Invalid folder import options.');
  const { maxFiles = 1000, maxDirectories = 500, maxDepth = 32 } = options;
  if ([maxFiles, maxDirectories, maxDepth].some(limit => !Number.isSafeInteger(limit) || limit < 0) || !Number.isSafeInteger(maxFiles + maxDirectories)) throw new Error('Folder import limits must be nonnegative safe integers.');
  const source = assertSafePath(directory);
  if (inside(source, library.root)) throw new Error('The destination library cannot be a folder import source.');
  if (!fs.lstatSync(source).isDirectory()) throw new Error('Select a regular directory for folder import.');

  const result = emptyResult();
  const limit = (message, at) => {
    const error = new Error(`Folder import limit exceeded: ${message}`);
    error.code = 'FOLDER_IMPORT_LIMIT'; error.phase = 'preflight'; error.failedPath = at;
    error.partialResult = copy(result); // No folders or assets have been written.
    throw error;
  };
  if (maxDirectories < 1) limit(`directories exceed ${maxDirectories}.`, source);
  const rootName = path.basename(source) || path.parse(source).root.replace(/[\\/:]+/g, '') || 'Imported folder';
  const plan = [{ path: source, name: rootName, parentIndex: null, depth: 0, files: [], available: true }];
  let fileCount = 0, entryCount = 0;
  // This additional work bound prevents thousands of blocked links/entries
  // from bypassing the file and directory limits. opendir streams entries, so
  // a huge source directory is never first loaded into one unbounded array.
  const maxEntries = maxFiles + maxDirectories;
  for (let index = 0; index < plan.length; index++) {
    const descriptor = plan[index];
    let handle;
    try {
      assertSafePath(descriptor.path);
      handle = fs.opendirSync(descriptor.path);
    } catch (error) {
      if (index === 0) throw error;
      descriptor.available = false;
      result.skipped.push({ path: descriptor.path, reason: error.message });
      continue;
    }
    try {
      let entry;
      while ((entry = handle.readSync()) !== null) {
        const entryPath = path.join(descriptor.path, entry.name);
        if (++entryCount > maxEntries) limit(`walk entries exceed ${maxEntries}.`, entryPath);
        let stat;
        try {
          // Protected .library/Eagle components are rejected by the path guard
          // before it accesses them; links are refused before opening targets.
          assertSafePath(entryPath);
          if (inside(entryPath, library.root)) throw new Error('The destination library subtree is excluded from folder imports.');
          stat = fs.lstatSync(entryPath);
        } catch (error) { result.skipped.push({ path: entryPath, reason: error.message }); continue; }
        if (stat.isDirectory()) {
          const depth = descriptor.depth + 1;
          if (depth > maxDepth) limit(`depth exceeds ${maxDepth}.`, entryPath);
          if (plan.length >= maxDirectories) limit(`directories exceed ${maxDirectories}.`, entryPath);
          plan.push({ path: entryPath, name: entry.name, parentIndex: index, depth, files: [], available: true });
        } else if (stat.isFile()) {
          if (++fileCount > maxFiles) limit(`files exceed ${maxFiles}.`, entryPath);
          descriptor.files.push(entryPath);
        } else result.skipped.push({ path: entryPath, reason: 'Only regular files and directories can be imported.' });
      }
    } finally { handle.closeSync(); }
  }

  // Only after the bounded walk has finished do we create any destination
  // metadata. Each store operation is atomic; the entire multi-folder import
  // is intentionally reported as partial if a later operation fails.
  const createdIds = new Map();
  for (let index = 0; index < plan.length; index++) {
    const descriptor = plan[index];
    if (!descriptor.available) continue;
    try {
      assertSafePath(descriptor.path);
      if (!fs.lstatSync(descriptor.path).isDirectory()) throw new Error('The source directory changed after preflight.');
      const parentId = descriptor.parentIndex === null ? null : createdIds.get(descriptor.parentIndex);
      if (parentId === undefined) throw new Error('The imported parent folder is unavailable.');
      // The store validates folder names and parent IDs, rather than duplicating
      // its metadata rules in the filesystem walker.
      const folder = library.createFolder({ name: descriptor.name, parentId });
      createdIds.set(index, folder.id); result.folders.push(folder);
      if (descriptor.files.length) {
        const imported = library.importFiles(descriptor.files, { folderId: folder.id });
        for (const key of ['added', 'duplicates', 'skipped']) result[key].push(...imported[key]);
      }
    } catch (cause) {
      result.skipped.push({ path: descriptor.path, reason: cause.message });
      for (const pending of plan.slice(index)) {
        if (!pending.available) continue;
        for (const file of pending.files) result.skipped.push({ path: file, reason: 'Not imported after a folder import failure.' });
        if (pending !== descriptor) result.skipped.push({ path: pending.path, reason: 'Folder not created after a folder import failure.' });
      }
      const error = new Error(`Folder import stopped after ${result.added.length} added files and ${result.folders.length} created folders: ${cause.message}`, { cause });
      error.code = 'FOLDER_IMPORT_PARTIAL'; error.phase = 'write'; error.failedPath = descriptor.path;
      error.partialResult = copy(result);
      throw error;
    }
  }
  return copy(result);
}

module.exports = { importFolder };
