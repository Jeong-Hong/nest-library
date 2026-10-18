'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { assertSafePath, clone, hashFile, TYPES, FORBIDDEN_EXTENSIONS, MAX_FILE_SIZE, tagList } = require('./legacy-store.cjs');
const { inside, rootPath, relativePath, resolveSource, statRecord, sameStat } = require('./linked-paths.cjs');
const metadata = require('./file-metadata.cjs');
const key = value => process.platform === 'win32' ? value.toLowerCase() : value;
const visualHash = (raw,sha256) => raw?.imageHash && /^[a-f0-9]{64}$/i.test(raw.imageHash) ? crypto.createHash('sha256').update(JSON.stringify([raw.imageHash.toLowerCase(),raw.orientation,raw.profile])).digest('hex') : sha256;
const result = () => ({ added: [], updated: [], duplicates: [], skipped: [], folders: [], metadataSaved: 0 });
function change(library, ids, mutate) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try { const draft = library._draft(ids); mutate(draft); library._commit(draft, { recordHistory: false }); return; }
    catch (error) { if (!error.message.includes('changed concurrently') || attempt === 3) throw error; }
  }
}
function rootStatus(library, id, state, error = null) {
  library.refresh(); const root = library.meta.linkedFolders.find(root => root.id === id);
  if (!root || (root.status === state && root.error === error)) return;
  change(library, [], draft => Object.assign(draft.linkedFolders.find(root => root.id === id), { status: state, error }));
}
function connect(library, directory) {
  library.refresh(); const source = assertSafePath(directory), stat = fs.lstatSync(source);
  if (!stat.isDirectory()) throw Error('일반 폴더를 선택해 주세요.');
  rootPath(library, { path: source });
  const same = library.meta.linkedFolders.find(root=>root.identity?.dev===String(stat.dev)&&root.identity?.ino===String(stat.ino));
  if(same){relink(library,same.id,source);return {...result(),rootId:same.id,connected:true};}
  if (library.meta.linkedFolders.length >= 100) throw Error('최대 100개 폴더를 연결할 수 있습니다.');
  for (const root of library.meta.linkedFolders) if (inside(source, root.path) || inside(root.path, source)) throw Error('이미 연결한 폴더와 겹칩니다. 기존 연결을 사용해 주세요.');
  const id = crypto.randomUUID(), folderId = crypto.randomUUID();
  change(library, [], draft => {
    draft.folders.push({ id: folderId, name: path.basename(source) || '연결된 폴더', parentId: null, autoTags: [], order: draft.folders.length, linkedRootId: id, linkedRelativePath: '' });
    draft.linkedFolders.push({ id, path: source, folderId, enabled: true, identity: { dev: String(stat.dev), ino: String(stat.ino) }, status: 'scanning', error: null });
  });
  return { ...result(), rootId: id, connected: true, folders: [clone(library.meta.folders.find(folder => folder.id === folderId))] };
}
function walk(library, root) {
  const directory = rootPath(library, root), files = [], directories = ['']; let entries = 0;
  for (let index = 0; index < directories.length; index++) {
    const relative = directories[index], full = path.join(directory, ...relative.split('/').filter(Boolean));
    assertSafePath(full); const handle = fs.opendirSync(full);
    try {
      let entry;
      while ((entry = handle.readSync()) !== null) {
        if (++entries > 150000) throw Error('폴더 연결 검사 한도: 150,000개 항목');
        if (entry.name.startsWith('.nest-meta-')) continue;
        const child = relative ? relative + '/' + entry.name : entry.name;
        let stat;
        try { relativePath(child); assertSafePath(path.join(directory, ...child.split('/'))); stat = fs.lstatSync(path.join(directory, ...child.split('/'))); }
        catch (error) { if (/protected|links|reparse/i.test(error.message)) continue; throw error; }
        if (stat.isDirectory()) {
          if (directories.length >= 10000 || child.split('/').length > 32) throw Error('폴더 연결 검사 한도: 폴더 10,000개 / 깊이 32');
          directories.push(child);
        } else if (stat.isFile() && stat.nlink === 1) {
          const ext = path.extname(entry.name).slice(1).toLowerCase();
          if (FORBIDDEN_EXTENSIONS.has(ext) || !/^[a-z0-9]{0,16}$/.test(ext) || ext === 'xmp' || stat.size > MAX_FILE_SIZE) continue;
          if (files.length >= 100000) throw Error('폴더 연결 검사 한도: 파일 100,000개');
          files.push({ relative: child, stat: statRecord(stat), ext });
        }
      }
    } finally { handle.closeSync(); }
  }
  return { files, directories };
}
function ensureFolders(library, root, directories) {
  library.refresh(); const existing = new Map(library.meta.folders.filter(folder => folder.linkedRootId === root.id).map(folder => [key(folder.linkedRelativePath), folder.id]));
  const missing = directories.filter(relative => !existing.has(key(relative)));
  if (missing.length) change(library, [], draft => {
    for (const relative of missing) {
      const id = crypto.randomUUID(), parent = relative.split('/').slice(0, -1).join('/');
      draft.folders.push({ id, name: relative.split('/').at(-1), parentId: existing.get(key(parent)), autoTags: [], order: draft.folders.length, linkedRootId: root.id, linkedRelativePath: relative }); existing.set(key(relative), id);
    }
  });
  return existing;
}
function safeEmbedded(value) {
  const tags = tagList(value.tags.slice(0, 200).map(tag => tag.trim().slice(0, 128)).filter(Boolean));
  const notes = value.notes.trim().slice(0, 100000);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(notes)) throw Error('원본 메타데이터에 지원하지 않는 제어 문자가 있습니다.');
  return { tags, rating: Math.round(value.rating), notes };
}
async function scanRoot(library, root, output, { settleMs = 700, batchSize = 100 } = {}) {
  const recovered = root.status === 'offline';
  let inventory;
  try { inventory = walk(library, root); }
  catch (error) { rootStatus(library, root.id, /ENOENT|ENODEV|ENOTDIR/.test(error.code || '') ? 'offline' : 'error', error.message); output.skipped.push({ path: root.path, reason: error.message }); return; }
  const beforeFolders=new Set(library.meta.folders.map(folder=>folder.id));
  const folders = ensureFolders(library, root, inventory.directories), seen = new Set(inventory.files.map(file => key(file.relative)));
  output.folders.push(...library.meta.folders.filter(folder=>!beforeFolders.has(folder.id)));
  const known = library.db.prepare("SELECT data FROM assets WHERE json_extract(data,'$.source.rootId')=?").all(root.id).map(row => JSON.parse(row.data));
  const byPath = new Map(known.map(item => [key(item.source.relativePath), item])), byIdentity = new Map();
  for (const item of known) if (!seen.has(key(item.source.relativePath))) {
    const identity = item.source.stat.dev + ':' + item.source.stat.ino;
    byIdentity.set(identity, byIdentity.has(identity) ? null : item);
  }
  const excluded = new Set(library.db.prepare('SELECT relativePath FROM linked_exclusions WHERE root=?').all(root.id).map(row => row.relativePath));
  const observe = library.db.prepare('INSERT INTO linked_observations VALUES (?,?,?,?) ON CONFLICT(root,relativePath) DO UPDATE SET signature=excluded.signature,since=excluded.since');
  let processed = 0, waiting = false;
  for (const file of inventory.files) {
    if (excluded.has(key(file.relative))) continue;
    let item = byPath.get(key(file.relative)) || byIdentity.get(file.stat.dev + ':' + file.stat.ino);
    if (item && sameStat(item.source.stat, file.stat) && !item.source.missing && !recovered && item.source.relativePath === file.relative) continue;
    if (processed >= batchSize) { waiting = true; continue; }
    const observation = library.db.prepare('SELECT signature,since FROM linked_observations WHERE root=? AND relativePath=?').get(root.id, key(file.relative)), signature = JSON.stringify(file.stat);
    if (!observation || observation.signature !== signature) {
      observe.run(root.id, key(file.relative), signature, Date.now());
      if (settleMs > 0) { waiting = true; continue; }
    } else if (Date.now() - observation.since < settleMs) { waiting = true; continue; }
    processed++;
    const full = path.join(root.path, ...file.relative.split('/'));
    try {
      rootPath(library, root); assertSafePath(full);
      const raw = metadata.SUPPORTED.has(file.ext) ? await metadata.read(full) : null, embedded = raw ? safeEmbedded(raw) : { tags: [], rating: 0, notes: '' };
      const sha256 = hashFile(full), after = statRecord(fs.lstatSync(full));
      if (!sameStat(file.stat, after)) { waiting = true; continue; }
      const folderId = folders.get(key(file.relative.split('/').slice(0, -1).join('/'))), now = new Date().toISOString();
      library.refresh(); if (item) item = library.getItem(item.id);
      const pending = item && ['pending', 'error', 'conflict'].includes(item.source.metadata?.state);
      const conflict = pending && metadata.fingerprint(item) !== metadata.fingerprint(embedded);
      const base = item || { id: crypto.randomUUID(), name: path.basename(file.relative, path.extname(file.relative)), tags: [], rating: 0, notes: '', url: '', annotations: [], folderIds: [], addedAt: now, modifiedAt: now, trashedAt: null };
      const source = { rootId: root.id, relativePath: file.relative, folderId, stat: after, missing: false, imageDataHash: raw?.imageHash || null, metadata: { state: conflict ? 'conflict' : raw ? 'saved' : 'unsupported', valueHash: metadata.fingerprint(conflict || !raw ? base : embedded), error: conflict ? '원본이 외부에서 변경됐습니다. 앱 정보를 보존했습니다. 원본에 다시 저장할지 확인해 주세요.' : raw ? null : '이 형식은 앱 DB에만 저장됩니다.' } };
      const contentHash = visualHash(raw,sha256);
      const imageChanged = item && contentHash !== item.contentHash;
      change(library, item ? [item.id] : [], draft => {
        let current = item ? draft.items[0] : clone(base);
        // Do not replace edits which arrived while ExifTool was reading the source.
        const latestPending = item && metadata.fingerprint(current) !== metadata.fingerprint(base);
        if (!conflict && !latestPending && raw) Object.assign(current, embedded);
        if (latestPending) source.metadata = { ...current.source.metadata, state: 'conflict', error: '검사 중 앱 정보가 변경됐습니다. 원본에 다시 저장해 주세요.' };
        Object.assign(current, { ext: file.ext, mime: TYPES[file.ext]?.[0] || 'application/octet-stream', kind: TYPES[file.ext]?.[1] || 'other', fileName: current.id + (file.ext ? '.' + file.ext : ''), originalName: path.basename(file.relative), size: after.size, sha256, contentHash, source: clone(source), folderIds: [...new Set([...current.folderIds.filter(id => id !== item?.source.folderId), folderId])] });
        if(item && current.name===path.basename(item.originalName,path.extname(item.originalName)))current.name=path.basename(file.relative,path.extname(file.relative));
        if (!item || imageChanged || item.source.missing || recovered) Object.assign(current, { analysisStatus: 'pending', mediaError: null });
        if (!item) current.tags = tagList([...new Set([...current.tags, ...library._folderAutoTags([folderId], draft)])]);
        if (!item) draft.items.push(current);
      });
      const updated = library.getItem(base.id); (item ? output.updated : output.added).push(updated);
    } catch (error) { output.skipped.push({ path: full, reason: error.message }); waiting = true; }
  }
  const missing = known.filter(item => !seen.has(key(item.source.relativePath)) && !item.source.missing && !output.updated.some(updated => updated.id === item.id));
  if (missing.length) change(library, missing.map(item => item.id), draft => { for (const item of draft.items) { item.source.missing = true; item.analysisStatus = 'unsupported'; item.mediaError = '원본 파일을 찾을 수 없습니다.'; } });
  // Observations exist only for files awaiting a stable read; cap their lifetime.
  library.db.prepare('DELETE FROM linked_observations WHERE root=? AND since<?').run(root.id, Date.now() - 86400000);
  const failure=output.skipped.find(entry=>inside(entry.path,root.path));
  rootStatus(library, root.id, failure?'error':waiting?'scanning':'ready',failure?.reason||null);
}
async function saveMetadata(library, item) {
  if (!metadata.SUPPORTED.has(item.ext)) return false;
  let temporary;
  try {
    const file = resolveSource(library, item), before = statRecord(fs.lstatSync(file));
    if (!sameStat(before, item.source.stat) || hashFile(file) !== item.sha256) throw Error('원본이 외부에서 변경됐습니다. 파일을 다시 확인한 뒤 원본에 다시 저장해 주세요.');
    temporary = path.join(path.dirname(file), '.nest-meta-' + crypto.randomUUID() + '.' + item.ext);
    assertSafePath(temporary);
    await metadata.writeCopy(file, temporary, item);
    const verified = await metadata.read(temporary);
    if (metadata.fingerprint(safeEmbedded(verified)) !== metadata.fingerprint(item)) throw Error('원본 메타데이터 기록 검증에 실패했습니다.');
    if (item.source.imageDataHash && item.source.imageDataHash !== verified.imageHash) throw Error('이미지 데이터 보존 검증에 실패하여 원본을 교체하지 않았습니다.');
    // Brief decoder/antivirus locks on Windows may release while the original
    // stays unchanged. Recheck the original before each bounded replacement try.
    for(let attempt=0;attempt<4;attempt++){
      const currentFile = resolveSource(library, item);
      if (currentFile !== file || !sameStat(before, statRecord(fs.lstatSync(file))) || hashFile(file) !== item.sha256) throw Error('저장 중 원본이 변경되어 교체하지 않았습니다. 다시 확인해 주세요.');
      try{fs.renameSync(temporary,file);temporary=null;break;}catch(error){if(attempt===3||!['EPERM','EACCES','EBUSY'].includes(error.code))throw error;await new Promise(resolve=>setTimeout(resolve,50*2**attempt));}
    }
    const after = statRecord(fs.lstatSync(file)), sha256 = hashFile(file);
    change(library, [item.id], draft => {
      const current = draft.items[0];
      Object.assign(current, { sha256, size: after.size });
      current.source.stat = after;
      current.source.metadata = { state: metadata.fingerprint(current) === metadata.fingerprint(item) ? 'saved' : 'pending', valueHash: metadata.fingerprint(current), error: null, savedAt: new Date().toISOString() };
    });
    return true;
  } catch (error) {
    change(library, [item.id], draft => { draft.items[0].source.metadata = { state: 'error', valueHash: metadata.fingerprint(draft.items[0]), error: String(error.message).slice(0, 1000) }; });
    return false;
  } finally {
    if (temporary && inside(temporary, path.dirname(temporary)) && path.basename(temporary).startsWith('.nest-meta-')) { try { assertSafePath(temporary); fs.unlinkSync(temporary); } catch {} }
  }
}
async function sync(library, options = {}) {
  library.refresh(); const output = result();
  const pending = library.db.prepare("SELECT data FROM assets WHERE json_extract(data,'$.source.metadata.state')='pending' AND trashedAt IS NULL LIMIT 25").all();
  for (const row of pending) {
    const item = JSON.parse(row.data), root = library.meta.linkedFolders.find(root => root.id === item.source.rootId);
    if (root?.enabled && await saveMetadata(library, item)) output.metadataSaved++;
  }
  library.refresh();
  for (const root of [...library.meta.linkedFolders]) if (root.enabled) await scanRoot(library, root, output, options);
  return output;
}
async function retryMetadata(library, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000) throw Error('1~1000개 파일을 선택해 주세요.');
  library.refresh();const observed=new Map();
  for(const id of ids){const item=library.getItem(id);if(!item.source||!metadata.SUPPORTED.has(item.ext))throw Error('연결된 JPEG·PNG·WebP·TIFF 파일을 선택해 주세요.');const file=resolveSource(library,item),stat=statRecord(fs.lstatSync(file)),raw=await metadata.read(file),sha256=hashFile(file);if(!sameStat(stat,statRecord(fs.lstatSync(file))))throw Error('원본이 변경 중입니다. 저장이 끝난 뒤 다시 시도해 주세요.');observed.set(id,{stat,raw,sha256,relative:item.source.relativePath,rootId:item.source.rootId});}
  change(library, ids, draft => { for (const item of draft.items) {
    const record=observed.get(item.id);if(item.source.relativePath!==record.relative||item.source.rootId!==record.rootId)throw Error('원본 연결이 변경됐습니다. 다시 확인해 주세요.');
    const contentHash=visualHash(record.raw,record.sha256);if(contentHash!==item.contentHash)item.analysisStatus='pending';
    item.source.stat=record.stat;item.source.imageDataHash=record.raw.imageHash;item.sha256=record.sha256;item.size=record.stat.size;item.contentHash=contentHash;
    item.source.metadata = { state: 'pending', valueHash: metadata.fingerprint(item), error: null };
  } });
  return { queued: ids.length };
}
function relink(library, id, directory) {
  library.refresh(); const root = library.meta.linkedFolders.find(root => root.id === id);
  if (!root) throw Error('연결된 폴더를 찾을 수 없습니다.');
  const source = assertSafePath(directory), stat = fs.lstatSync(source); rootPath(library, { path: source });
  if (library.meta.linkedFolders.some(other => other.id !== id && (inside(source, other.path) || inside(other.path, source)))) throw Error('다른 연결과 겹치는 폴더입니다.');
  const ids=library.db.prepare("SELECT id FROM assets WHERE json_extract(data,'$.source.rootId')=?").all(id).map(row=>row.id);
  change(library, ids, draft => {Object.assign(draft.linkedFolders.find(root => root.id === id), { path: source, enabled: true, identity: { dev: String(stat.dev), ino: String(stat.ino) }, status: 'scanning', error: null });for(const item of draft.items)item.source.missing=true;});
  return { reconnected: true };
}
function disconnect(library, id, dbFile) {
  library.refresh(); const root = library.meta.linkedFolders.find(root => root.id === id);
  if (!root) throw Error('연결된 폴더를 찾을 수 없습니다.');
  const ids = library.db.prepare("SELECT id FROM assets WHERE json_extract(data,'$.source.rootId')=?").all(id).map(row => row.id);
  if (ids.length) { library.bulkTrash(ids, true); require('./permanent-delete.cjs').permanentlyDelete(library, ids, { dbFile }); }
  change(library, [], draft => {
    const removed = new Set(draft.folders.filter(folder => folder.linkedRootId === id).map(folder => folder.id));
    for (const folder of draft.folders) if (removed.has(folder.id)) { delete folder.linkedRootId; delete folder.linkedRelativePath; }
    draft.linkedFolders = draft.linkedFolders.filter(root => root.id !== id);
  });
  library.deleteFolder(root.folderId);
  library.db.prepare('DELETE FROM linked_exclusions WHERE root=?').run(id); library.db.prepare('DELETE FROM linked_observations WHERE root=?').run(id);
  return { disconnected: true, removed: ids.length };
}
module.exports = { connect, sync, retryMetadata, relink, disconnect, saveMetadata };
