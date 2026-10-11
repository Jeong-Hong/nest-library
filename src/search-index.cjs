'use strict';

// Disposable search acceleration. The JSON manifest is always authoritative.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const INDEX_VERSION = 1;
const documentText = item => [item.name, ...item.tags, item.notes, item.url].join('\n').toLowerCase();

class SearchIndex {
  constructor(root, { assertSafePath, DatabaseSync } = {}) {
    this.root = root;
    this.guard = assertSafePath;
    this.cache = path.join(root, 'cache');
    this.file = path.join(this.cache, 'search-index.sqlite');
    this.identity = path.join(this.cache, 'search-index.identity.json');
    this.DatabaseSync = DatabaseSync;
    this.db = null;
    this.stateRef = null;
    this.documents = null;
    this.signature = null;
    this.disabled = false;
    this.stats = { available: null, ready: false, rebuilds: 0, refreshes: 0, lastBuildMs: 0, lastCandidateCount: null, error: null };
  }

  _guardFiles() {
    if (typeof this.guard !== 'function') throw new Error('Search cache requires a storage path guard.');
    // These are fixed direct children. Guard their shared ancestry once, then
    // retain individual link/reparse checks without repeating that ancestry.
    this.guard(this.cache);
    for (const file of [this.identity, this.file, `${this.file}-wal`, `${this.file}-shm`, `${this.file}-journal`]) {
      let stat;
      try { stat = fs.lstatSync(file); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      if (stat.isSymbolicLink()) throw new Error('Symbolic links and junctions are not allowed in the search cache.');
      const normal = value => path.resolve(value).replace(/\\/g, '/').toLowerCase();
      if (normal(fs.realpathSync(file)) !== normal(file)) throw new Error('Redirected or reparse search cache paths are not allowed.');
      if (!stat.isFile()) throw new Error('Search cache entries must be regular files.');
    }
  }

  _open(state) {
    if (this.disabled) return false;
    if (this.db) return true;
    if (this.DatabaseSync === null) throw new Error('SQLite is unavailable.');
    const Database = this.DatabaseSync ?? require('node:sqlite').DatabaseSync;
    this._guardFiles();
    if (!fs.existsSync(this.cache)) fs.mkdirSync(this.cache);
    if (!fs.statSync(this.cache).isDirectory()) throw new Error('Search cache must be a directory.');
    if (fs.existsSync(this.identity)) {
      const identity = JSON.parse(fs.readFileSync(this.identity, 'utf8'));
      if (identity.application !== 'eagle-replica-search' || identity.version !== INDEX_VERSION || identity.libraryId !== state.libraryId) throw new Error('Search cache identity mismatch.');
    } else {
      if ([this.file, `${this.file}-wal`, `${this.file}-shm`, `${this.file}-journal`].some(file => fs.existsSync(file))) throw new Error('Unidentified database cannot be adopted.');
      fs.writeFileSync(this.identity, JSON.stringify({ application: 'eagle-replica-search', version: INDEX_VERSION, libraryId: state.libraryId }), { flag: 'wx' });
    }
    this.db = new Database(this.file, { allowExtension: false });
    this.db.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = NORMAL;');
    const integrity = this.db.prepare('PRAGMA quick_check').get();
    if (!integrity || Object.values(integrity)[0] !== 'ok') throw new Error('Search database is corrupt.');
    this.db.exec("CREATE TABLE IF NOT EXISTS index_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE VIRTUAL TABLE IF NOT EXISTS asset_search USING fts5(id UNINDEXED, text, tokenize='trigram');");
    this.stats.available = true;
    return true;
  }

  _metadata() {
    return Object.fromEntries(this.db.prepare('SELECT key, value FROM index_meta').all().map(row => [row.key, row.value]));
  }

  _refresh(state, signature) {
    if (this.stateRef === state && this.signature === signature) return;
    const started = performance.now();
    const meta = this._metadata();
    const count = this.db.prepare('SELECT count(*) AS count FROM asset_search').get().count;
    const nextDocuments = new Map(state.items.map(item => [item.id, documentText(item)]));
    const fresh = meta.signature === signature && meta.libraryId === state.libraryId && meta.version === String(INDEX_VERSION) && Number(meta.revision) === state.revision && count === state.items.length;
    if (!fresh) {
      const canDiff = this.documents && this.signature === meta.signature && meta.libraryId === state.libraryId && count === this.documents.size;
      const removed = canDiff ? [...this.documents.keys()].filter(id => !nextDocuments.has(id)) : [];
      const updated = canDiff ? [...nextDocuments].filter(([id, content]) => this.documents.get(id) !== content) : [...nextDocuments];
      const rebuild = !canDiff || removed.length + updated.length > Math.max(100, state.items.length / 4);
      const insert = this.db.prepare('INSERT INTO asset_search (id, text) VALUES (?, ?)');
      const remove = this.db.prepare('DELETE FROM asset_search WHERE id = ?');
      const saveMeta = this.db.prepare('INSERT OR REPLACE INTO index_meta (key, value) VALUES (?, ?)');
      this.db.exec('BEGIN IMMEDIATE');
      try {
        if (rebuild) {
          this.db.exec('DELETE FROM asset_search');
          for (const [id, content] of nextDocuments) insert.run(id, content);
        } else {
          for (const id of removed) remove.run(id);
          for (const [id, content] of updated) { if (this.documents.has(id)) remove.run(id); insert.run(id, content); }
        }
        for (const [key, value] of Object.entries({ signature, libraryId: state.libraryId, version: INDEX_VERSION, revision: state.revision })) saveMeta.run(key, String(value));
        this.db.exec('COMMIT');
      } catch (error) { try { this.db.exec('ROLLBACK'); } catch {} throw error; }
      this.stats[rebuild ? 'rebuilds' : 'refreshes']++;
    }
    this.documents = nextDocuments;
    this.stateRef = state;
    this.signature = signature;
    this.stats.ready = true;
    this.stats.lastBuildMs = performance.now() - started;
  }

  candidates(state, signature, tokens) {
    // Trigram tokenization counts Unicode code points, rather than UTF-16 units.
    const positive = tokens.filter(token => !token.exclude && [...token.term].length >= 3);
    if (!positive.length || this.disabled) return null;
    try {
      if (!this._open(state)) return null;
      this._guardFiles();
      this._refresh(state, signature);
      const expression = positive.map(token => `"${token.term.replace(/"/g, '""')}"`).join(' AND ');
      const ids = new Set(this.db.prepare('SELECT id FROM asset_search WHERE asset_search MATCH ?').all(expression).map(row => row.id));
      this.stats.lastCandidateCount = ids.size;
      return ids;
    } catch (error) {
      this.disabled = true;
      this.stats.available = false;
      this.stats.ready = false;
      this.stats.error = error.message;
      this.close();
      return null;
    }
  }

  invalidate() { this.stateRef = null; }
  close() { this.stateRef = null; if (this.db) { try { this.db.close(); } catch {} this.db = null; } }
  info() { return { ...this.stats }; }
}

module.exports = { SearchIndex };
