'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const legacy=require('./legacy-store.cjs');
const {Library:JSONLibrary,clone,normalizedPath,APPLICATION,VERSION,DEFAULT_SETTINGS}=legacy;
const META_KEYS=['application','version','root','libraryId','revision','folders','smartFolders','tagGroups','settings','linkedFolders'];
const metaOf=state=>Object.fromEntries(META_KEYS.map(key=>[key,clone(key==='linkedFolders'?(state[key]||[]):state[key])]));
const sortName=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\d+/g,n=>n.replace(/^0+(?=\d)/,'').padStart(24,'0'));
const SCHEMA=`CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE assets(id TEXT PRIMARY KEY,data TEXT NOT NULL,name TEXT NOT NULL,nameSort TEXT NOT NULL,notes TEXT NOT NULL,url TEXT NOT NULL,ext TEXT NOT NULL,kind TEXT NOT NULL,size INTEGER NOT NULL,rating INTEGER NOT NULL,addedAt INTEGER NOT NULL,modifiedAt INTEGER NOT NULL,width REAL,height REAL,duration REAL,trashedAt TEXT,sha256 TEXT NOT NULL,aiSignature TEXT NOT NULL);
CREATE INDEX asset_added ON assets(trashedAt,addedAt,id);CREATE INDEX asset_name ON assets(trashedAt,nameSort,id);CREATE INDEX asset_modified ON assets(trashedAt,modifiedAt,id);CREATE INDEX asset_size ON assets(trashedAt,size,id);CREATE INDEX asset_rating ON assets(trashedAt,rating,id);CREATE INDEX asset_hash ON assets(sha256);
CREATE TABLE asset_tags(item TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,tag TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(item,tag));CREATE INDEX tags_lookup ON asset_tags(tag,item);
CREATE TABLE asset_folders(item TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,folder TEXT NOT NULL,PRIMARY KEY(item,folder));CREATE INDEX folders_lookup ON asset_folders(folder,item);
CREATE TABLE asset_colors(item TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,r INTEGER,g INTEGER,b INTEGER);CREATE INDEX colors_item ON asset_colors(item);
CREATE TABLE manual_folders(folder TEXT PRIMARY KEY);CREATE TABLE manual_orders(folder TEXT NOT NULL,item TEXT NOT NULL,position INTEGER NOT NULL,PRIMARY KEY(folder,item));CREATE INDEX manual_rank ON manual_orders(folder,position);
CREATE VIRTUAL TABLE asset_search USING fts5(id UNINDEXED,text,tokenize='trigram');PRAGMA user_version=1;`;
function guardEntry(file){legacy.assertSafePath(file);if(fs.existsSync(file)){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.nlink!==1)throw new Error('Library storage must be an ordinary non-linked file.');}}
class Library extends JSONLibrary{
 constructor(root){
  super(root,{deferred:true});this._undo=[];this._redo=[];this.closed=false;this.fullReads=0;this.rowsWritten=0;this.commits=0;
  this.root=legacy.assertSafePath(root);this.files=path.join(this.root,'files');this.manifest=path.join(this.root,'library.sqlite');this.legacyManifest=path.join(this.root,'library.json');
  if(!fs.existsSync(path.dirname(this.root)))throw new Error('Create the library parent directory first.');if(!fs.existsSync(this.root))fs.mkdirSync(this.root);if(!fs.statSync(this.root).isDirectory())throw new Error('Library root must be a directory.');
  for(const suffix of ['','-wal','-shm'])guardEntry(this.manifest+suffix);guardEntry(this.legacyManifest);if(!fs.existsSync(this.manifest))this._initialize();
  const probe=new DatabaseSync(this.manifest,{readOnly:true,allowExtension:false});let state;
  try{state=JSON.parse(probe.prepare("SELECT value FROM metadata WHERE key='state'").get()?.value);this._identity(state);if(probe.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw new Error('SQLite integrity check failed');}finally{probe.close();}
  this.db=new DatabaseSync(this.manifest,{allowExtension:false,timeout:5000});this.db.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA cache_size=-8192;CREATE TABLE IF NOT EXISTS permanent_deletions(item TEXT PRIMARY KEY,fileName TEXT NOT NULL);CREATE INDEX IF NOT EXISTS manual_order_item ON manual_orders(item);CREATE TABLE IF NOT EXISTS linked_exclusions(root TEXT NOT NULL,relativePath TEXT NOT NULL,PRIMARY KEY(root,relativePath));CREATE TABLE IF NOT EXISTS linked_observations(root TEXT NOT NULL,relativePath TEXT NOT NULL,signature TEXT NOT NULL,since INTEGER NOT NULL,PRIMARY KEY(root,relativePath));');this._setState(state);this._validateState({...this.meta,items:[],folderItemOrders:{}},{checkOwnedPaths:false});this._assertWritable();
 }
 _identity(state){if(!state||state.application!==APPLICATION||state.version!==VERSION||state.root!==normalizedPath(this.root)||typeof state.libraryId!=='string')throw new Error('Library manifest identity or version mismatch.');}
 _initialize(){
  let state;if(fs.existsSync(this.legacyManifest)){if(fs.statSync(this.legacyManifest).size>128*1024*1024)throw new Error('Legacy migration limit: 128 MiB');const old=new JSONLibrary(this.root);state=clone(old.state);old.close();}
  else{if(fs.readdirSync(this.root).some(name=>name!=='files')||(fs.existsSync(this.files)&&(!fs.statSync(this.files).isDirectory()||fs.readdirSync(this.files).length)))throw new Error('A non-empty folder without the app manifest cannot be adopted.');if(!fs.existsSync(this.files))fs.mkdirSync(this.files);state={application:APPLICATION,version:VERSION,root:normalizedPath(this.root),libraryId:crypto.randomUUID(),revision:1,items:[],folders:[],smartFolders:[],tagGroups:[],folderItemOrders:{},settings:{...DEFAULT_SETTINGS}};}
  this._validateState(state);const temporary=path.join(this.root,'.library-'+crypto.randomUUID()+'.sqlite.part');guardEntry(temporary);const db=new DatabaseSync(temporary,{allowExtension:false});
  try{db.exec('PRAGMA foreign_keys=ON;BEGIN IMMEDIATE;'+SCHEMA);this._writeRows(db,state.items);this._writeOrders(db,{},state.folderItemOrders);db.exec('CREATE TABLE linked_exclusions(root TEXT NOT NULL,relativePath TEXT NOT NULL,PRIMARY KEY(root,relativePath))');for(const exclusion of state.linkedExclusions||[])db.prepare('INSERT INTO linked_exclusions VALUES (?,?)').run(exclusion.root,exclusion.relativePath);db.prepare('INSERT INTO metadata VALUES (?,?)').run('state',JSON.stringify(metaOf(state)));db.exec('COMMIT');if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('SELECT count(*) AS n FROM assets').get().n!==state.items.length)throw new Error('Migration verification failed');db.close();fs.renameSync(temporary,this.manifest);}
  catch(error){try{db.close();}catch{}if(fs.existsSync(temporary))fs.unlinkSync(temporary);throw error;}
 }
 _setState(state){this._identity(state);state.linkedFolders??=[];this.meta=state;this.state={...state};Object.defineProperty(this.state,'folderItemOrders',{enumerable:true,get:()=>this.orders()});Object.defineProperty(this.state,'items',{enumerable:true,get:()=>this.allItems()});this._catalogCache=null;}
 refresh(){if(this.closed)throw new Error('Library is closed');const state=JSON.parse(this.db.prepare("SELECT value FROM metadata WHERE key='state'").get().value);if(state.revision!==this.meta.revision)this._setState(state);return this.state;}
 _assertWritable(){legacy.assertSafePath(this.root);legacy.assertSafePath(this.files);if(!fs.statSync(this.files).isDirectory())throw new Error('Library storage directories have changed.');for(const suffix of ['','-wal','-shm'])guardEntry(this.manifest+suffix);}
 allItems(){this.fullReads++;return this.db.prepare('SELECT data FROM assets ORDER BY rowid').all().map(row=>JSON.parse(row.data));}
 count(){return this.db.prepare('SELECT count(*) AS n FROM assets').get().n;}
 exportState(){this.db.exec('BEGIN');try{this.refresh();return {...clone(this.meta),folderItemOrders:this.orders(),items:this.allItems(),linkedExclusions:this.db.prepare('SELECT root,relativePath FROM linked_exclusions').all()};}finally{this.db.exec('COMMIT');}}
 _draft(ids){this.refresh();if(ids===undefined&&this._draftScope!==undefined)ids=this._draftScope;const next={...clone(this.meta),items:ids===undefined?this.allItems():ids.length?this._items(ids).map(clone):[]};let orders;Object.defineProperty(next,'_ordersLoaded',{get:()=>orders!==undefined});Object.defineProperty(next,'folderItemOrders',{get:()=>orders??=this.orders(),set:value=>{orders=value;}});return next;}
 orders(){const result=Object.fromEntries(this.db.prepare('SELECT folder FROM manual_folders').all().map(row=>[row.folder,[]]));for(const row of this.db.prepare('SELECT folder,item FROM manual_orders ORDER BY folder,position').all())(result[row.folder]??=[]).push(row.item);return result;}
 _writeOrders(db,before,after){const remove=db.prepare('DELETE FROM manual_orders WHERE folder=?'),put=db.prepare('INSERT INTO manual_orders VALUES (?,?,?)');for(const folder of new Set([...Object.keys(before),...Object.keys(after)])){if(JSON.stringify(before[folder])===JSON.stringify(after[folder]))continue;remove.run(folder);db.prepare('DELETE FROM manual_folders WHERE folder=?').run(folder);if(Object.hasOwn(after,folder))db.prepare('INSERT INTO manual_folders VALUES (?)').run(folder);(after[folder]||[]).forEach((id,index)=>put.run(folder,id,index));}}
 _scoped(ids,operation){const prior=this._draftScope;this._draftScope=ids;try{return operation();}finally{this._draftScope=prior;}}
 deleteFolder(id){this.refresh();if(this.meta.folders.some(folder=>folder.id===id&&folder.linkedRootId))throw Error('연결된 원본 폴더는 폴더 연결 관리에서 해제해 주세요.');return this._scoped(this.insertionIds({trash:'all',folderId:id}),()=>super.deleteFolder(id));}
 updateFolder(id,patch){this.refresh();if(this.meta.folders.some(folder=>folder.id===id&&folder.linkedRootId)&&['name','parentId'].some(key=>Object.hasOwn(patch||{},key)))throw Error('연결된 폴더의 이름과 위치는 탐색기에서 변경해 주세요.');return Object.hasOwn(patch||{},'autoTags')?this._scoped(this.insertionIds({trash:'all',folderId:id}),()=>super.updateFolder(id,patch)):super.updateFolder(id,patch);}
 _transformTags(transform){const names=this.db.prepare('SELECT DISTINCT name FROM asset_tags').all().map(x=>x.name).filter(name=>JSON.stringify(legacy.tagList(transform([name])))!==JSON.stringify([name]));const ids=names.length?this.db.prepare('SELECT DISTINCT a.id AS item FROM asset_tags t JOIN assets a ON a.id=t.item WHERE t.name IN ('+names.map(()=>'?').join(',')+') ORDER BY a.rowid').all(...names).map(x=>x.item):[];return this._scoped(ids,()=>super._transformTags(transform));}
 _decode(row){const item=JSON.parse(row.data);if(!item||item.id!==row.id||typeof item.fileName!=='string'||!/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9]{1,16})?$/.test(item.fileName)||!/^[a-f0-9]{64}$/.test(item.sha256)||!Number.isSafeInteger(item.size)||item.size<0)throw new Error('Invalid stored asset identity');return item;}
 _itemMap(){this._assetStatement??=this.db.prepare('SELECT id,data FROM assets WHERE id=?');return {get:id=>{const row=this._assetStatement.get(id);return row?this._decode(row):undefined;}};}
 _knownHashes(){const current=new Map();return {get:key=>current.get(key)||this.db.prepare('SELECT id FROM assets WHERE sha256=? LIMIT 1').get(key)?.id,has:key=>current.has(key)||!!this.db.prepare('SELECT 1 FROM assets WHERE sha256=? LIMIT 1').get(key),set:(key,id)=>current.set(key,id)};}
 _writeRows(db,items){
  const columns=['id','data','name','nameSort','notes','url','ext','kind','size','rating','addedAt','modifiedAt','width','height','duration','trashedAt','sha256','aiSignature'];
  const put=db.prepare('INSERT INTO assets VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET '+columns.slice(1).map(c=>c+'=excluded.'+c).join(',')),old=db.prepare('SELECT rowid FROM assets WHERE id=?');
  const removeTags=db.prepare('DELETE FROM asset_tags WHERE item=?'),removeFolders=db.prepare('DELETE FROM asset_folders WHERE item=?'),removeColors=db.prepare('DELETE FROM asset_colors WHERE item=?');
  const tag=db.prepare('INSERT INTO asset_tags VALUES (?,?,?)'),folder=db.prepare('INSERT INTO asset_folders VALUES (?,?)'),color=db.prepare('INSERT INTO asset_colors VALUES (?,?,?,?)');const delSearch=db.prepare('DELETE FROM asset_search WHERE rowid=?'),search=db.prepare('INSERT INTO asset_search(rowid,id,text) VALUES (?,?,?)');
  const pending=db.prepare("SELECT 1 FROM sqlite_master WHERE name='permanent_deletions'").get()?db.prepare('SELECT 1 FROM permanent_deletions WHERE item=?'):null;
  for(const item of items){if(pending?.get(item.id))throw new Error('영구 삭제 정리 중인 자료는 수정하거나 복원할 수 없습니다.');
   if(item.source){if(item.source.folderId&&!item.folderIds.includes(item.source.folderId))item.folderIds.push(item.source.folderId);const {fingerprint,SUPPORTED}=require('./file-metadata.cjs'),valueHash=fingerprint(item);if(item.source.metadata?.valueHash!==valueHash)item.source.metadata={state:SUPPORTED.has(item.ext)?'pending':'unsupported',valueHash,error:SUPPORTED.has(item.ext)?null:'이 형식은 앱 DB에만 저장됩니다.'};}
   const previous=old.get(item.id);if(previous){delSearch.run(previous.rowid);removeTags.run(item.id);removeFolders.run(item.id);removeColors.run(item.id);}
   const inserted=put.run(item.id,JSON.stringify(item),item.name.toLowerCase(),sortName(item.name),item.notes.toLowerCase(),item.url.toLowerCase(),item.ext,item.kind,item.size,item.rating,Date.parse(item.addedAt),Date.parse(item.modifiedAt),item.width??null,item.height??null,item.duration??null,item.trashedAt,item.sha256,require('./asset-signature.cjs').itemSignature(item));
   for(const name of item.tags)tag.run(item.id,name.toLowerCase(),name);for(const id of item.folderIds)folder.run(item.id,id);for(const hex of new Set([...(item.colors||[]),...(item.dominantColor?[item.dominantColor]:[])]))color.run(item.id,...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
   search.run(previous?.rowid??inserted.lastInsertRowid,item.id,[item.name,...item.tags,item.notes,item.url].join('\n').toLowerCase());}
 }
 _commit(next,{recordHistory=true,clearHistory=false}={}){
  this._assertWritable();const before=clone(this.meta),prior=next.items.map(item=>this._itemMap().get(item.id)).filter(Boolean),priorMap=new Map(prior.map(x=>[x.id,x]));
  const previousOrders=next._ordersLoaded?this.orders():{},nextOrders=next._ordersLoaded?next.folderItemOrders:{};
  const history=recordHistory?this._metadataHistoryEntry({...before,folderItemOrders:previousOrders,items:prior},{...next,folderItemOrders:nextOrders}):null,changed=next.items.filter(item=>JSON.stringify(item)!==JSON.stringify(priorMap.get(item.id)));
  this._validateState({...next,folderItemOrders:{}},{checkOwnedPaths:false});const meta=metaOf(next);meta.revision=before.revision+1;
  const reserved=new Set([...meta.folders,...meta.smartFolders,...meta.tagGroups].map(x=>x.id)),touched=new Set(next.items.map(x=>x.id));if(changed.some(item=>reserved.has(item.id))||[...reserved].some(id=>this.db.prepare('SELECT 1 FROM assets WHERE id=?').get(id)))throw new Error('Invalid or duplicate record ID in manifest.');
  for(const [folderId,ids]of Object.entries(nextOrders)){this._folder(folderId,next);if(!Array.isArray(ids)||ids.length>100000||new Set(ids).size!==ids.length||ids.some(id=>!touched.has(id)&&!this.db.prepare('SELECT 1 FROM assets WHERE id=?').get(id)))throw new Error('Manual order contains duplicate or unknown item IDs.');}
  this.db.exec('BEGIN IMMEDIATE');try{const current=JSON.parse(this.db.prepare("SELECT value FROM metadata WHERE key='state'").get().value);if(current.revision!==before.revision)throw new Error('Library changed concurrently; retry the operation.');this._writeRows(this.db,changed);if(next._ordersLoaded)this._writeOrders(this.db,previousOrders,nextOrders);this.db.prepare("UPDATE metadata SET value=? WHERE key='state'").run(JSON.stringify(meta));this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}
  this._setState(meta);this.commits++;this.rowsWritten+=changed.length;if(clearHistory){this._undo=[];this._redo=[];}else if(history){this._redo=[];if(history.length>64*1024*1024)this._undo=[];else{this._undo.push(history);while(this._undo.length>10||this._undo.reduce((n,x)=>n+x.length,0)>64*1024*1024)this._undo.shift();}}
 }
 getSearchIndexInfo(){return {available:true,ready:!this.closed,backend:'primary-sqlite-fts5',rebuilds:0,refreshes:this.commits};}
 getStorageInfo(){return {backend:'sqlite',rows:this.count(),fullReads:this.fullReads,rowsWritten:this.rowsWritten,commits:this.commits};}
 close(){if(this.closed)return;this.db?.close();this.closed=true;}
 snapshot(){this._assertWritable();this.refresh();return {items:this.allItems(),...clone(Object.fromEntries(['folders','smartFolders','tagGroups','folderItemOrders','settings','linkedFolders'].map(key=>[key,key==='folderItemOrders'?this.orders():this.meta[key]])))};}
 catalog(){
  this.db.exec('BEGIN');try{
  this.refresh();const recent=Date.now()-30*86400000,key=this.meta.revision+':'+Math.floor(recent/60000);if(this._catalogCache?.key===key)return clone(this._catalogCache.value);
  const counts=this.db.prepare(`SELECT count(*) AS "all",coalesce(sum(addedAt>=?),0) AS recent,coalesce(sum(rating>0),0) AS starred,coalesce(sum(NOT EXISTS(SELECT 1 FROM asset_folders f WHERE f.item=a.id)),0) AS unfiled,coalesce(sum(NOT EXISTS(SELECT 1 FROM asset_tags t WHERE t.item=a.id)),0) AS untagged FROM assets a WHERE trashedAt IS NULL`).get(recent);counts.trash=this.db.prepare('SELECT count(*) AS n FROM assets WHERE trashedAt IS NOT NULL').get().n;
  const folderCounts=Object.fromEntries(this.db.prepare('SELECT folder,count(*) AS n FROM asset_folders f JOIN assets a ON a.id=f.item WHERE a.trashedAt IS NULL GROUP BY folder').all().map(x=>[x.folder,x.n]));const tags=this.db.prepare('SELECT t.name,count(*) AS count FROM asset_tags t JOIN assets a ON a.id=t.item WHERE a.trashedAt IS NULL GROUP BY t.name ORDER BY count DESC,t.name').all();
  for(const folder of this.meta.folders){if(!this.meta.folders.some(child=>child.parentId===folder.id))continue;const ids=[...this._folderSubtree(folder.id)];folderCounts[folder.id]=this.db.prepare('SELECT count(DISTINCT f.item) AS n FROM asset_folders f JOIN assets a ON a.id=f.item WHERE a.trashedAt IS NULL AND f.folder IN ('+ids.map(()=>'?').join(',')+')').get(...ids).n;}
  const value={items:[],...clone(Object.fromEntries(['folders','smartFolders','tagGroups','folderItemOrders','settings','linkedFolders'].map(k=>[k,k==='folderItemOrders'?{}:this.meta[k]]))),counts,folderCounts,tags,revision:this.meta.revision,itemCount:counts.all+counts.trash};this._catalogCache={key,value};return clone(value);
  }finally{this.db.exec('COMMIT');}
 }
 insertionIds(filters){const q=this._compile(filters);return this.db.prepare('SELECT a.id FROM assets a WHERE '+q.where+' ORDER BY a.rowid').all(...q.params).map(row=>row.id);}
 _compile(filters){return require('./sql-query.cjs').compile(this,filters);}
 queryIds(filters={}, {offset=0,limit=100000}={}){if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>100000)throw new Error('Invalid selection range');const q=this._compile(filters);return this.db.prepare('SELECT a.id FROM assets a WHERE '+q.where+' ORDER BY '+q.order+' LIMIT ? OFFSET ?').all(...q.params,limit,offset).map(x=>x.id);}
 getItems(ids){if(!Array.isArray(ids)||ids.length>1000)throw new Error('Item lookup limit: 1000');this._assertWritable();return ids.length?this._items(ids).map(clone):[];}
 updateSelection(ids,patch,{tags=null,tagMode='add',folders=null,folderMode='add'}={}){
  if(!['add','remove','replace'].includes(tagMode)||!['add','remove','replace'].includes(folderMode))throw new Error('Invalid selection mode');
  if(Array.isArray(ids)&&ids.length>1000)return this.streamSelection(ids,patch,{tags,tagMode,folders,folderMode});
  const next=this._draft(ids),items=this._items(ids,next),base=this._validatedPatch(patch,next),now=new Date().toISOString();
  if(tags!==null)legacy.tagList(tags);if(folders!==null)folders.forEach(id=>this._folder(id,next));
  const merge=(old,values,mode)=>mode==='replace'?values:mode==='remove'?old.filter(x=>!values.includes(x)):[...new Set([...old,...values])];
  for(const item of items){const individual={...base};if(tags!==null)individual.tags=merge(item.tags,tags,tagMode);if(folders!==null)individual.folderIds=merge(item.folderIds,folders,folderMode);
   const validated=this._validatedPatch(individual,next),added=validated.folderIds?.filter(id=>!item.folderIds.includes(id))||[],prior=[...item.tags];Object.assign(item,validated,{modifiedAt:now});
   if(added.length)item.tags=legacy.tagList([...new Set([...prior,...item.tags,...this._folderAutoTags(added,next)])]);}
  this._commit(next);return {changedCount:items.length};
 }
 // Explicit large selections still touch every chosen row, but retain only 256
 // complete assets at once. The transaction and bounded UTF-8 history are atomic.
 streamEdit(ids,transform,{recordHistory=true}={}){
  if(!Array.isArray(ids)||!ids.length||ids.length>100000||ids.some(id=>typeof id!=='string'))throw new Error('Select 1 to 100000 item IDs.');
  ids=[...new Set(ids)];this._assertWritable();this.refresh();const before=clone(this.meta),meta={...before,revision:before.revision+1};let written=0,parts=[],historyBytes=13,historyChanged=false;
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const current=JSON.parse(this.db.prepare("SELECT value FROM metadata WHERE key='state'").get().value);if(current.revision!==before.revision)throw new Error('Library changed concurrently; retry the operation.');
   for(let offset=0;offset<ids.length;offset+=256){const changed=[];
    for(const id of ids.slice(offset,offset+256)){const prior=this._itemMap().get(id);if(!prior)throw new Error('Unknown item ID: '+id);const item=clone(prior);transform(item,before);
     if(JSON.stringify(item)===JSON.stringify(prior))continue;changed.push(item);
     if(recordHistory){const previous=this._editableItem(prior),updated=this._editableItem(item);if(JSON.stringify(previous)!==JSON.stringify(updated)){historyChanged=true;if(parts){const part=Buffer.from(JSON.stringify({id,before:previous,after:updated}));historyBytes+=part.length+1;if(historyBytes>64*1024*1024)parts=null;else parts.push(part);}}}
    }
    this._validateState({...before,folderItemOrders:{},items:changed},{checkOwnedPaths:false});this._writeRows(this.db,changed);written+=changed.length;
   }
   this.db.prepare("UPDATE metadata SET value=? WHERE key='state'").run(JSON.stringify(meta));this.db.exec('COMMIT');
  }catch(error){this.db.exec('ROLLBACK');throw error;}
  this._setState(meta);this.commits++;this.rowsWritten+=written;
  if(historyChanged){this._redo=[];if(!parts)this._undo=[];else{const segments=[Buffer.from('{"items":[')];parts.forEach((part,index)=>{if(index)segments.push(Buffer.from(','));segments.push(part);});segments.push(Buffer.from(']}'));this._undo.push(Buffer.concat(segments));while(this._undo.length>10||this.getHistoryInfo().bytes>64*1024*1024)this._undo.shift();}}
  return {changedCount:written,historyDropped:historyChanged&&!parts};
 }
 streamSelection(ids,patch,{tags,tagMode,folders,folderMode}){
  this.refresh();const base=this._validatedPatch(patch,this.meta),now=new Date().toISOString();if(tags!==null)tags=legacy.tagList(tags);if(folders!==null){if(!Array.isArray(folders))throw new Error('Folders must be an array');folders.forEach(id=>this._folder(id,this.meta));}
  const merge=(old,values,mode)=>mode==='replace'?values:mode==='remove'?old.filter(x=>!values.includes(x)):[...new Set([...old,...values])];
  return this.streamEdit(ids,(item,state)=>{const individual={...base};if(tags!==null)individual.tags=merge(item.tags,tags,tagMode);if(folders!==null)individual.folderIds=merge(item.folderIds,folders,folderMode);const validated=this._validatedPatch(individual,state),added=validated.folderIds?.filter(id=>!item.folderIds.includes(id))||[],prior=[...item.tags];Object.assign(item,clone(validated),{modifiedAt:now});if(added.length)item.tags=legacy.tagList([...new Set([...prior,...item.tags,...this._folderAutoTags(added,state)])]);});
 }
 bulkTrash(ids,trashed){const now=new Date().toISOString();return this.streamEdit(ids,item=>{item.trashedAt=trashed?(item.trashedAt||now):null;item.modifiedAt=now;});}
 applyAssetHistory(buffer,direction){
  if(!['before','after'].includes(direction))throw new Error('Invalid history direction');const entry=JSON.parse(buffer.toString('utf8'));if(Object.keys(entry).some(key=>key!=='items'))throw new Error('This history includes folder metadata');const changes=new Map(entry.items.map(change=>[change.id,change[direction]])),now=new Date().toISOString();
  return this.streamEdit([...changes.keys()],item=>Object.assign(item,clone(changes.get(item.id)),{modifiedAt:now}),{recordHistory:false});
 }
 _applyMetadataHistory(direction){const source=direction==='before'?this._undo:this._redo,target=direction==='before'?this._redo:this._undo,buffer=source.at(-1);if(buffer){const entry=JSON.parse(buffer.toString('utf8'));if(entry.items.length>1000&&Object.keys(entry).length===1){this.applyAssetHistory(buffer,direction);source.pop();target.push(buffer);return {changed:true,history:this.getHistoryInfo()};}}return super._applyMetadataHistory(direction);}
 query(filters={}){const q=this._compile(filters);return this.db.prepare('SELECT a.id,a.data FROM assets a WHERE '+q.where+' ORDER BY '+q.order).all(...q.params).map(x=>this._decode(x));}
 queryPage(filters={}, {offset=0,limit=200}={}){
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>500)throw new Error('Page offset must be nonnegative and limit must be 1 to 500.');const q=this._compile(filters);this.db.exec('BEGIN');
  try{const totals=this.db.prepare('SELECT count(*) AS total,coalesce(sum(size),0) AS totalBytes FROM assets a WHERE '+q.where).get(...q.params);const items=this.db.prepare('SELECT a.id,a.data FROM assets a WHERE '+q.where+' ORDER BY '+q.order+' LIMIT ? OFFSET ?').all(...q.params,limit,offset).map(x=>this._decode(x));const revision=JSON.parse(this.db.prepare("SELECT value FROM metadata WHERE key='state'").get().value).revision;return {items,...totals,offset,limit,nextOffset:offset+limit<totals.total?offset+limit:null,revision};}finally{this.db.exec('COMMIT');}
 }
}
module.exports={Library,MAX_FILE_SIZE:legacy.MAX_FILE_SIZE,assertSafePath:legacy.assertSafePath};
