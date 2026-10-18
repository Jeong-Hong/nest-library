'use strict';

// Independent backup format. It never reads an Eagle library or uses Eagle code.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Library, MAX_FILE_SIZE, assertSafePath } = require('./store.cjs');

const FORMAT = 'nest-library-backup';
const VERSION = 1;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const FILE_NAME = /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9]{1,16})?$/;
const MAX_JSON_SIZE = 128 * 1024 * 1024;
const OWNER_FILE = '.owner.json';
const clone = value => JSON.parse(JSON.stringify(value));
const identity = stat => `${stat.dev}:${stat.ino}`;
const normalized = value => path.resolve(value).replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return !!relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function ordinary(candidate, kind) {
  const resolved = assertSafePath(candidate);
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink() || (kind === 'directory' ? !stat.isDirectory() : !stat.isFile())) {
    throw new Error(`Backup storage must use ordinary ${kind} paths without links.`);
  }
  if (kind === 'file' && stat.nlink !== 1) throw new Error('Hard-linked files are not allowed in backup storage.');
  if (normalized(fs.realpathSync(resolved)) !== normalized(resolved)) throw new Error('Redirected backup paths are not allowed.');
  return stat;
}

function stableFile(candidate, callback) {
  const before = ordinary(candidate, 'file');
  const descriptor = fs.openSync(candidate, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.nlink !== 1 || identity(opened) !== identity(before)) throw new Error('File identity changed during backup access.');
    const result = callback(descriptor, opened);
    const after = fs.fstatSync(descriptor), current = ordinary(candidate, 'file');
    if (identity(current) !== identity(opened) || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs) {
      throw new Error('File changed during backup access.');
    }
    return result;
  } finally { fs.closeSync(descriptor); }
}

function fileDigest(file) {
  return stableFile(file, (descriptor, stat) => {
    const hash = crypto.createHash('sha256'), buffer = Buffer.allocUnsafe(1024 * 1024);
    let read;
    while ((read = fs.readSync(descriptor, buffer, 0, buffer.length, null))) hash.update(buffer.subarray(0, read));
    return { size: stat.size, sha256: hash.digest('hex') };
  });
}

function readJSON(file) {
  return stableFile(file, (descriptor, stat) => {
    if (stat.size > MAX_JSON_SIZE) throw new Error('Backup JSON exceeds the 128 MiB limit.');
    return JSON.parse(fs.readFileSync(descriptor, 'utf8'));
  });
}

function writeNew(file, value) {
  assertSafePath(file);
  const descriptor = fs.openSync(file, 'wx', 0o600);
  try { fs.writeFileSync(descriptor, `${JSON.stringify(value, null, 2)}\n`, 'utf8'); fs.fsyncSync(descriptor); }
  finally { fs.closeSync(descriptor); }
}

function copyChecked(source, destination, expected) {
  assertSafePath(destination);
  const result = stableFile(source, (sourceFD, stat) => {
    if (stat.size > MAX_FILE_SIZE) throw new Error('Backup asset exceeds the 2 GiB limit.');
    const destinationFD = fs.openSync(destination, 'wx', 0o600);
    const hash = crypto.createHash('sha256'), buffer = Buffer.allocUnsafe(1024 * 1024);
    let count = 0;
    try {
      let read;
      while ((read = fs.readSync(sourceFD, buffer, 0, buffer.length, null))) {
        hash.update(buffer.subarray(0, read)); count += read;
        let offset = 0;
        while (offset < read) offset += fs.writeSync(destinationFD, buffer, offset, read - offset, null);
      }
      fs.fsyncSync(destinationFD);
    } finally { fs.closeSync(destinationFD); }
    return { size: count, sha256: hash.digest('hex') };
  });
  if (expected && (result.size !== expected.size || result.sha256 !== expected.sha256)) throw new Error('Stored asset hash or size does not match the library manifest.');
  const copied = fileDigest(destination);
  if (copied.size !== result.size || copied.sha256 !== result.sha256) throw new Error('Backup copy verification failed.');
  return copied;
}

function assetName(name) {
  if (typeof name !== 'string' || !FILE_NAME.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw new Error('Invalid backup asset path.');
  return name;
}

function payloadPath(relative) {
  if (relative === 'library.json') return relative;
  if (typeof relative !== 'string' || !relative.startsWith('files/')) throw new Error('Invalid backup payload path.');
  return `files/${assetName(relative.slice(6))}`;
}

function assertRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record) || Object.keys(record).some(key => !['path', 'size', 'sha256'].includes(key))) throw new Error('Invalid backup file record.');
  payloadPath(record.path);
  if (!Number.isSafeInteger(record.size) || record.size < 0 || record.size > MAX_FILE_SIZE || !/^[a-f0-9]{64}$/.test(record.sha256)) throw new Error('Invalid backup file hash or size.');
}

class BackupManager {
  constructor(dataRoot) {
    this.dataRoot = assertSafePath(dataRoot);
    if (!fs.existsSync(this.dataRoot)) fs.mkdirSync(this.dataRoot, { recursive: true });
    this.rootIdentity = identity(ordinary(this.dataRoot, 'directory'));
    this.backups = path.join(this.dataRoot, 'backups');
    this.restoredLibraries = path.join(this.dataRoot, 'restored-libraries');
    this.owner = this._storage(this.backups, 'nest-library-backup-storage');
    this.restoreOwner = this._storage(this.restoredLibraries, 'nest-library-restore-storage', this.owner.ownerId);
    this.backupsIdentity = identity(ordinary(this.backups, 'directory'));
    this.restoredIdentity = identity(ordinary(this.restoredLibraries, 'directory'));
    this._assertStorage();
  }

  _storage(root, application, ownerId) {
    assertSafePath(root);
    if (!fs.existsSync(root)) fs.mkdirSync(root);
    ordinary(root, 'directory');
    const ownerFile = path.join(root, OWNER_FILE);
    if (!fs.existsSync(ownerFile)) {
      if (fs.readdirSync(root).length) throw new Error('Nonempty backup storage without an ownership marker cannot be adopted.');
      const marker = { application, version: VERSION, ownerId: ownerId || crypto.randomUUID(), root: normalized(root), dataRoot: normalized(this.dataRoot) };
      const temporary = path.join(root, `.owner-${crypto.randomUUID()}.part`);
      try { writeNew(temporary, marker); fs.renameSync(temporary, ownerFile); }
      finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
    }
    const marker = readJSON(ownerFile);
    if (marker.application !== application || marker.version !== VERSION || !UUID.test(marker.ownerId) || marker.root !== normalized(root) || marker.dataRoot !== normalized(this.dataRoot) || (ownerId && marker.ownerId !== ownerId)) {
      throw new Error('Backup storage ownership or root identity mismatch.');
    }
    return marker;
  }

  _assertStorage() {
    if (identity(ordinary(this.dataRoot, 'directory')) !== this.rootIdentity || identity(ordinary(this.backups, 'directory')) !== this.backupsIdentity || identity(ordinary(this.restoredLibraries, 'directory')) !== this.restoredIdentity) throw new Error('Backup directory identity changed.');
    for (const [root, expected] of [[this.backups, this.owner], [this.restoredLibraries, this.restoreOwner]]) {
      const actual = readJSON(path.join(root, OWNER_FILE));
      if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Backup storage ownership marker changed.');
    }
  }

  _backupRoot(id) {
    if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Invalid backup ID.');
    const root = assertSafePath(path.join(this.backups, id));
    if (!inside(this.backups, root)) throw new Error('Backup path escapes its storage root.');
    return root;
  }

  _ownedLibraryRoot(root) {
    return typeof root === 'string' && inside(this.dataRoot, path.resolve(root)) && normalized(root) !== normalized(this.backups) && !inside(this.backups, path.resolve(root)) && normalized(root) !== normalized(this.restoredLibraries);
  }

  _assets(files) {
    ordinary(files, 'directory');
    return fs.readdirSync(files).sort().map(name => {
      assetName(name); ordinary(path.join(files, name), 'file'); return name;
    });
  }

  _validateLibrary(state, root, files) {
    // Use the same pure validation as Library without constructing/adopting a source library.
    const validator = Object.create(Library.prototype);
    validator.root = root; validator.files = files;
    validator._validateState(state);
    const records = new Map();
    for (const item of state.items) {
      if (item.source) continue;
      assetName(item.fileName);
      const prior = records.get(item.fileName);
      if (prior && (prior.sha256 !== item.sha256 || prior.size !== item.size)) throw new Error('Conflicting library records reference the same asset.');
      records.set(item.fileName, item);
    }
    return records;
  }

  _inspect(root, id, finalRoot = root) {
    ordinary(root, 'directory');
    const names = fs.readdirSync(root).sort();
    if (JSON.stringify(names) !== JSON.stringify(['backup.json', 'files', 'library.json'])) throw new Error('Backup payload is missing files or contains unexpected entries.');
    const metadata = readJSON(path.join(root, 'backup.json'));
    if (metadata.application !== FORMAT || metadata.version !== VERSION || metadata.id !== id || metadata.ownerId !== this.owner.ownerId || metadata.backupRoot !== normalized(finalRoot) || !this._ownedLibraryRoot(metadata.sourceRoot) || !Number.isFinite(Date.parse(metadata.createdAt)) || typeof metadata.libraryId !== 'string') throw new Error('Backup identity, root, or version mismatch.');
    assertSafePath(metadata.sourceRoot);
    if (!Array.isArray(metadata.files) || !Number.isSafeInteger(metadata.itemCount) || metadata.itemCount < 0 || !Number.isSafeInteger(metadata.fileCount) || metadata.fileCount < 0 || !Number.isSafeInteger(metadata.totalBytes) || metadata.totalBytes < 0) throw new Error('Invalid backup inventory.');
    const records = new Map();
    let total = 0;
    for (const record of metadata.files) {
      assertRecord(record);
      const key = record.path.toLowerCase();
      if (records.has(key)) throw new Error('Duplicate backup payload path.');
      records.set(key, record); total += record.size;
      if (!Number.isSafeInteger(total)) throw new Error('Backup size exceeds the supported inventory limit.');
    }
    const assets = this._assets(path.join(root, 'files'));
    const expectedPaths = ['library.json', ...assets.map(name => `files/${name}`)].map(name => name.toLowerCase()).sort();
    if (JSON.stringify([...records.keys()].sort()) !== JSON.stringify(expectedPaths) || metadata.fileCount !== assets.length || metadata.totalBytes !== total) throw new Error('Backup file inventory or size mismatch.');
    for (const record of records.values()) {
      const file = path.join(root, ...record.path.split('/'));
      const result = fileDigest(file);
      if (result.size !== record.size || result.sha256 !== record.sha256) throw new Error(`Backup file hash or size mismatch: ${record.path}`);
    }
    const state = readJSON(path.join(root, 'library.json'));
    if (state.root !== metadata.sourceRoot || state.libraryId !== metadata.libraryId || state.items?.length !== metadata.itemCount) throw new Error('Backup library identity or item inventory mismatch.');
    const expected = this._validateLibrary(state, metadata.sourceRoot, path.join(root, 'files'));
    for (const [name, item] of expected) {
      const record = records.get(`files/${name}`.toLowerCase());
      if (!record || item.sha256 !== record.sha256 || item.size !== record.size) throw new Error('Backup asset does not match the library manifest.');
    }
    return { metadata, state, records };
  }

  _summary(metadata, valid = true, error) {
    return { id: metadata.id, createdAt: metadata.createdAt || null, libraryId: metadata.libraryId || null, itemCount: metadata.itemCount ?? null, fileCount: metadata.fileCount ?? null, totalBytes: metadata.totalBytes ?? null, valid, ...(error ? { error } : {}) };
  }

  _cleanup(root, originalIdentity, parent) {
    // Only an unpublished/published directory created by this call may be removed.
    if (!originalIdentity || !inside(parent, root)) return;
    try {
      this._assertStorage();
      if (identity(ordinary(root, 'directory')) !== originalIdentity) return;
      const check = directory => {
        ordinary(directory, 'directory');
        for (const entry of fs.readdirSync(directory)) {
          const child = path.join(directory, entry), stat = fs.lstatSync(child);
          if (stat.isSymbolicLink()) throw new Error('Refuse cleanup of redirected staging content.');
          if (stat.isDirectory()) check(child); else ordinary(child, 'file');
        }
      };
      check(root);
      fs.rmSync(root, { recursive: true, force: false });
    } catch { /* Preserve uncertain staging content; never follow a changed storage boundary. */ }
  }

  create(library) {
    this._assertStorage();
    if (!(library instanceof Library) || !this._ownedLibraryRoot(library.root)) throw new Error('Backups require an owned Library inside this app data root.');
    const state = library.exportState();
    ordinary(library.root, 'directory'); ordinary(library.manifest, 'file');
    if (path.resolve(library.manifest) !== path.join(library.root, 'library.sqlite') || path.resolve(library.files) !== path.join(library.root, 'files')) throw new Error('Library storage identity mismatch.');
    const expected = this._validateLibrary(state, library.root, library.files);
    const names = this._assets(library.files);
    for (const name of expected.keys()) if (!names.includes(name)) throw new Error('The library has a missing owned asset.');
    const sourceRootIdentity = identity(ordinary(library.root, 'directory'));
    const filesIdentity = identity(ordinary(library.files, 'directory'));
    const id = crypto.randomUUID(), finalRoot = this._backupRoot(id), stage = path.join(this.backups, `${id}.part`);
    let stageIdentity;
    try {
      fs.mkdirSync(stage); stageIdentity = identity(ordinary(stage, 'directory'));
      fs.mkdirSync(path.join(stage, 'files'));
      writeNew(path.join(stage, 'library.json'), state);
      const files = [{ path: 'library.json', ...fileDigest(path.join(stage, 'library.json')) }];
      for (const name of names) files.push({ path: `files/${name}`, ...copyChecked(path.join(library.files, name), path.join(stage, 'files', name), expected.get(name)) });
      if (identity(ordinary(library.root, 'directory')) !== sourceRootIdentity || identity(ordinary(library.files, 'directory')) !== filesIdentity || JSON.stringify(this._assets(library.files)) !== JSON.stringify(names) || library.refresh().revision !== state.revision) throw new Error('The library changed while creating its backup.');
      const metadata = { application: FORMAT, version: VERSION, id, ownerId: this.owner.ownerId, backupRoot: normalized(finalRoot), createdAt: new Date().toISOString(), sourceRoot: normalized(library.root), libraryId: state.libraryId, itemCount: state.items.length, fileCount: names.length, totalBytes: files.reduce((sum, record) => sum + record.size, 0), files };
      writeNew(path.join(stage, 'backup.json'), metadata);
      this._inspect(stage, id, finalRoot); this._assertStorage();
      if (fs.existsSync(finalRoot)) throw new Error('Backup destination already exists.');
      fs.renameSync(stage, finalRoot);
      return this._summary(metadata);
    } catch (error) { this._cleanup(stage, stageIdentity, this.backups); throw error; }
  }

  list() {
    this._assertStorage();
    const result = [];
    for (const name of fs.readdirSync(this.backups)) {
      if (name === OWNER_FILE || /^[a-f0-9-]+\.part$/.test(name)) continue;
      if (!UUID.test(name)) continue;
      try { result.push(this._summary(this._inspect(this._backupRoot(name), name).metadata)); }
      catch (error) { result.push(this._summary({ id: name }, false, error.message)); }
    }
    this._assertStorage();
    return result.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id));
  }

  restore(id) {
    this._assertStorage();
    const backupRoot = this._backupRoot(id), { state, records } = this._inspect(backupRoot, id);
    const backupIdentity = identity(ordinary(backupRoot, 'directory'));
    const restoreId = crypto.randomUUID(), root = path.join(this.restoredLibraries, restoreId), stage = path.join(this.restoredLibraries, `${restoreId}.part`);
    let stageIdentity, published = false;
    try {
      fs.mkdirSync(stage); stageIdentity = identity(ordinary(stage, 'directory'));
      fs.mkdirSync(path.join(stage, 'files'));
      for (const record of records.values()) if (record.path !== 'library.json') {
        copyChecked(path.join(backupRoot, ...record.path.split('/')), path.join(stage, ...record.path.split('/')), record);
      }
      const restoredState = clone(state); restoredState.root = normalized(stage);
      writeNew(path.join(stage, 'library.json'), restoredState);
      this._validateLibrary(restoredState, stage, path.join(stage, 'files'));
      for (const item of restoredState.items) {
        if (item.source) continue;
        const actual = fileDigest(path.join(stage, 'files', item.fileName));
        if (actual.size !== item.size || actual.sha256 !== item.sha256) throw new Error('Restored asset verification failed.');
      }
      // Recheck the immutable source before publishing the independently restored library.
      if (identity(ordinary(backupRoot, 'directory')) !== backupIdentity) throw new Error('Backup directory identity changed during restore.');
      this._inspect(backupRoot, id); this._assertStorage();
      const stageManifest = path.join(stage, 'library.json'), replacement = path.join(stage, `.manifest-${crypto.randomUUID()}.part`);
      restoredState.root = normalized(root);
      for(const linked of restoredState.linkedFolders||[])Object.assign(linked,{enabled:false,status:'paused',error:'백업 복구 후 원본 폴더를 다시 연결해 주세요.'});
      for(const item of restoredState.items)if(item.source)item.source.metadata={...item.source.metadata,state:'conflict',error:'복구한 앱 정보입니다. 원본에 다시 저장하기 전에 확인해 주세요.'};
      writeNew(replacement, restoredState); fs.renameSync(replacement, stageManifest);
      if (fs.existsSync(root)) throw new Error('Restore destination already exists.');
      fs.renameSync(stage, root); published = true;
      const restored = new Library(root);
      for (const item of restored.state.items) if(!item.source)restored.resolveItemFile(item.id);
      return restored;
    } catch (error) { this._cleanup(published ? root : stage, stageIdentity, this.restoredLibraries); throw error; }
  }
}

module.exports = { BackupManager };
