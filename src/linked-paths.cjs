'use strict';
const fs = require('node:fs'), path = require('node:path');
const { assertSafePath } = require('./legacy-store.cjs');
const comparable = file => process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file);
function inside(file, root) {
  const relative = path.relative(comparable(root), comparable(file));
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}
function relativePath(value) {
  if (typeof value !== 'string' || !value || value.length > 32000 || /[\\\u0000-\u001f:]/.test(value) || value.split('/').some(part => !part || part === '.' || part === '..') || path.isAbsolute(value)) throw Error('Invalid linked relative path');
  return value;
}
const statRecord = stat => ({ size: stat.size, mtimeMs: stat.mtimeMs, dev: String(stat.dev), ino: String(stat.ino) });
const sameStat = (a, b) => !!a && !!b && ['size', 'mtimeMs', 'dev', 'ino'].every(key => a[key] === b[key]);
function rootPath(library, root) {
  if (!root || typeof root.path !== 'string' || !path.isAbsolute(root.path)) throw Error('Invalid linked folder');
  const directory = assertSafePath(root.path);
  if (inside(directory, library.root) || inside(library.root, directory)) throw Error('앱 라이브러리와 겹치는 폴더는 연결할 수 없습니다.');
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory()) throw Error('연결된 원본 폴더를 찾을 수 없습니다.');
  if (root.identity && (root.identity.dev !== String(stat.dev) || root.identity.ino !== String(stat.ino))) throw Error('원본 폴더가 바뀌었습니다. 폴더를 다시 연결해 주세요.');
  return directory;
}
function resolveSource(library, item) {
  const source = item.source;
  if (!source) throw Error('Not a linked item');
  const root = library.meta.linkedFolders.find(root => root.id === source.rootId);
  if (root?.enabled === false) throw Error('이 폴더는 연결이 일시 중지되어 있습니다. 폴더를 다시 연결해 주세요.');
  const directory = rootPath(library, root), file = path.resolve(directory, ...relativePath(source.relativePath).split('/'));
  if (!inside(file, directory) || comparable(file) === comparable(directory)) throw Error('Linked file must stay inside its registered folder');
  assertSafePath(file);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1) throw Error('연결된 원본은 링크가 아닌 일반 파일이어야 합니다.');
  return file;
}
function validateConnections(state) {
  const roots = state.linkedFolders || [];
  if (!Array.isArray(roots) || roots.length > 100) throw Error('Invalid linked folder inventory');
  const ids = new Set();
  for (const root of roots) {
    if (!root || typeof root.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(root.id) || ids.has(root.id) || typeof root.path !== 'string' || !path.isAbsolute(root.path) || typeof root.enabled !== 'boolean' || !state.folders.some(folder => folder.id === root.folderId)) throw Error('Invalid linked folder registration');
    ids.add(root.id);
  }
  for (const item of state.items) if (item.source) {
    const source = item.source;
    if (!ids.has(source.rootId)) throw Error('Linked file has no registered folder');
    relativePath(source.relativePath);
    if (!source.stat || !Number.isSafeInteger(source.stat.size) || source.stat.size < 0 || !Number.isFinite(source.stat.mtimeMs) || typeof source.stat.dev !== 'string' || typeof source.stat.ino !== 'string' || typeof source.missing !== 'boolean' || !/^[a-f0-9]{64}$/.test(item.contentHash)) throw Error('Invalid linked file identity');
  }
  if(state.linkedExclusions!==undefined){if(!Array.isArray(state.linkedExclusions)||state.linkedExclusions.length>100000)throw Error('Invalid linked exclusions');for(const exclusion of state.linkedExclusions){if(!ids.has(exclusion.root))throw Error('Invalid excluded root');relativePath(exclusion.relativePath);}}
}
module.exports = { inside, relativePath, statRecord, sameStat, rootPath, resolveSource, validateConnections };
