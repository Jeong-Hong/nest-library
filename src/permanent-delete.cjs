'use strict';
const fs = require('node:fs'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { assertSafePath } = require('./store.cjs');

function ownedFile(library, item) {
  // Linked assets own only their catalog record. Never resolve or unlink the source.
  if (item.source) return null;
  if (!/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9]{1,16})?$/.test(item.fileName)) throw new Error('Invalid deletion file name');
  library._assertWritable();
  const file = path.resolve(library.files, item.fileName);
  if (path.dirname(file) !== path.resolve(library.files)) throw new Error('Deletion must stay inside library files');
  assertSafePath(file);
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new Error('영구 삭제 대상은 링크가 아닌 라이브러리 파일이어야 합니다.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return file;
}

function vectorDatabase(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) throw new Error('Invalid vector database path');
  for (const suffix of ['', '-wal', '-shm']) {
    const target = assertSafePath(file + suffix);
    if (fs.existsSync(target)) {
      const stat = fs.lstatSync(target);
      if (!stat.isFile() || stat.nlink !== 1) throw new Error('Invalid vector storage file');
    }
  }
  return fs.existsSync(file) ? new DatabaseSync(file, { allowExtension: false, timeout: 5000 }) : null;
}

// Durable intents bridge filesystem and two WAL databases. Every step is
// idempotent, so a crash or locked file can be resumed without restoring data.
function permanentlyDelete(library, ids, { dbFile, recover = false } = {}) {
  library._assertWritable(); library.refresh();
  if (recover) ids = library.db.prepare('SELECT item FROM permanent_deletions').all().map(row => row.item);
  if (recover && !ids.length) return { deletedCount: 0, cacheIdentities: [] };
  if (!Array.isArray(ids) || !ids.length || ids.length > 100000 || ids.some(id => typeof id !== 'string')) throw new Error('Select 1 to 100000 item IDs.');
  ids = [...new Set(ids)];
  const itemFor = id => { const item = library._itemMap().get(id); if (!item) throw new Error('Unknown item ID: ' + id); return item; };
  function* items() { for (const id of ids) yield itemFor(id); }
  const before = library.meta.revision;
  for (const item of items()) {
    if (!item.trashedAt) throw new Error('휴지통에 있는 자료만 영구 삭제할 수 있습니다.');
    const pending = library.db.prepare('SELECT fileName FROM permanent_deletions WHERE item=?').get(item.id);
    if (pending && pending.fileName !== item.fileName) throw new Error('Deletion identity changed');
    ownedFile(library, item);
  }
  const vectors = vectorDatabase(dbFile);
  try {
    library.db.exec('BEGIN IMMEDIATE');
    try {
      library.refresh();
      if (before !== library.meta.revision) throw new Error('Library changed concurrently; retry the operation.');
      const intent = library.db.prepare('INSERT OR IGNORE INTO permanent_deletions VALUES (?,?)');
      for (const item of items()) { if (!item.trashedAt) throw new Error('휴지통에 있는 자료만 영구 삭제할 수 있습니다.'); intent.run(item.id, item.fileName); }
      library.db.exec('COMMIT');
    } catch (error) { library.db.exec('ROLLBACK'); throw error; }
    library.clearMetadataHistory();
    if (vectors) {
      vectors.exec('PRAGMA secure_delete=ON; BEGIN IMMEDIATE');
      try {
        const remove = vectors.prepare('DELETE FROM embeddings WHERE library=? AND item=?');
        for (const id of ids) remove.run(library.meta.libraryId, id);
        vectors.exec('COMMIT');
      } catch (error) { vectors.exec('ROLLBACK'); throw error; }
    }
    for (const item of items()) {
      const file = ownedFile(library, item);
      if(file)try { fs.unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    const cacheIdentities = [];
    library.db.exec('BEGIN IMMEDIATE');
    try {
      library.refresh();
      const removeSearch = library.db.prepare('DELETE FROM asset_search WHERE rowid=(SELECT rowid FROM assets WHERE id=?)');
      const removeOrders = library.db.prepare('DELETE FROM manual_orders WHERE item=?');
      const removeAsset = library.db.prepare('DELETE FROM assets WHERE id=?');
      const removeIntent = library.db.prepare('DELETE FROM permanent_deletions WHERE item=?');
      for (const item of items()) {
        const current = library.getItem(item.id);
        if (!current.trashedAt || current.fileName !== item.fileName) throw new Error('Deletion identity changed');
        if(item.source)library.db.prepare('INSERT OR IGNORE INTO linked_exclusions VALUES (?,?)').run(item.source.rootId,process.platform==='win32'?item.source.relativePath.toLowerCase():item.source.relativePath);
        cacheIdentities.push((item.contentHash || item.sha256) + ':' + item.ext);
        removeSearch.run(item.id); removeOrders.run(item.id); removeAsset.run(item.id); removeIntent.run(item.id);
      }
      const meta = { ...library.meta, revision: library.meta.revision + 1 };
      library.db.prepare("UPDATE metadata SET value=? WHERE key='state'").run(JSON.stringify(meta));
      library.db.exec('COMMIT'); library._setState(meta); library.commits++;
    } catch (error) { library.db.exec('ROLLBACK'); throw error; }
    return { deletedCount: ids.length, cacheIdentities };
  } catch (error) {
    if (library.db.prepare('SELECT 1 FROM permanent_deletions LIMIT 1').get()) {
      throw new Error('영구 삭제 정리가 완료되지 않았습니다. 휴지통에서 다시 영구 삭제하거나 앱을 다시 실행해 주세요. ' + error.message);
    }
    throw error;
  } finally { vectors?.close(); }
}

module.exports = { permanentlyDelete };
