const { app, BrowserWindow, ipcMain, dialog, protocol, shell, nativeImage, session, clipboard, Menu } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { Library } = require('./store.cjs');
const { seedLibrary } = require('./seed.cjs');
const { decodePSD, inspectMedia } = require('./media.cjs');
const { BackupManager } = require('./backup.cjs');
const { ThumbnailCache } = require('./thumb-cache.cjs');
const { CaptureService, checkedURL, similarImages } = require('./capture.cjs');
const { xVideoPost, resolveXVideo, isPublicXMp4 } = require('./x-video.cjs');
const { LocalAPI } = require('./local-api.cjs');
const { captureWebPage } = require('./web-capture.cjs');
const { PluginManager } = require('./plugins.cjs');
const { importFolder } = require('./folder-import.cjs');
const { AIService } = require('./ai.cjs');
const { AIInstaller } = require('./ai-installer.cjs');
const { resolveProjectRoot } = require('./app-paths.cjs');
const { readClipboardCapture } = require('./clipboard.cjs');
const { WorkerPool } = require('./worker-pool.cjs');
const { AnalysisQueue } = require('./analysis-queue.cjs');
const { CaptureQueue } = require('./capture-queue.cjs');
const {ImagePreviewCache}=require('./image-preview-cache.cjs');
const {SPECIAL,isImageItem}=require('./image-formats.cjs');
const {LinkedController}=require('./linked-controller.cjs');

const codeRoot = path.resolve(__dirname, '..');
const identity = JSON.parse(fs.readFileSync(path.join(codeRoot, '.project-identity.json'), 'utf8'));
if (identity.id !== 'nest-library-independent-project') throw new Error('독립 프로젝트 식별자가 없습니다.');
const testMode = process.env.NEST_TEST_MODE === '1';
const projectRoot = resolveProjectRoot({codeRoot,identity,appData:app.getPath('appData'),testMode,testProjectRoot:process.env.NEST_TEST_PROJECT_ROOT});
function assertOrdinaryPath(target) {
  let current = path.parse(path.resolve(target)).root;
  for (const part of path.resolve(target).slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('프로젝트 경로에 링크를 사용할 수 없습니다.');
  }
}
assertOrdinaryPath(projectRoot);
assertOrdinaryPath(codeRoot);
const testRun = process.env.NEST_TEST_RUN || 'default';
if (testMode && !/^[a-zA-Z0-9_-]{1,64}$/.test(testRun)) throw new Error('Invalid test run id');
const dataRoot = testMode ? path.join(projectRoot, 'work', 'ui-tests', testRun) : path.join(projectRoot, 'data');
assertOrdinaryPath(dataRoot);
fs.mkdirSync(path.join(dataRoot, 'profile'), { recursive: true });
app.setName('Nest Library');
app.setPath('userData', path.join(dataRoot, 'profile'));
app.setPath('sessionData', path.join(dataRoot, 'profile'));
fs.mkdirSync(path.join(dataRoot, 'profile', 'crashes'), { recursive: true });
app.setPath('crashDumps', path.join(dataRoot, 'profile', 'crashes'));
app.setAppLogsPath(path.join(dataRoot, 'profile', 'logs'));
if (!testMode && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
protocol.registerSchemesAsPrivileged([
  { scheme: 'app-ui', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'thumb', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'preview', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
let win, library, backupManager, thumbnailCache, captureService, localAPI, apiError, pluginManager, aiService, aiSetup, backgroundPool, analysisQueue,captureQueue,imagePreviewCache,linkedController;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
const uiRoot = path.join(codeRoot, 'ui');
const pdfViewerOrigin = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai';
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' media: thumb: preview: data: blob:; media-src media: blob:; font-src 'self' media:; frame-src media:; connect-src 'self' media: blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'";
const uiFiles = new Set(['index.html','app.css','app.js','ai-ui.js','ai.css','virtual-layout.js','marquee.js','capture-queue-ui.js','image-ui.js','image-ui.css','preview3d.js',...['three.module.js','three.core.js','OBJLoader.js','STLLoader.js','GLTFLoader.js','OrbitControls.js','BufferGeometryUtils.js','SkeletonUtils.js'].map(name=>'vendor/'+name)]);
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function mediaFile(id) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new Error('Invalid media id');
  const item = library.getItem(id);
  if (!item) throw new Error('파일을 찾을 수 없습니다.');
  // The store owns all file coordinates; renderer supplies identifiers only.
  const file = library.resolveItemFile(id);
  const filesRoot = path.resolve(library.root, 'files');
  if (!item.source && !file.startsWith(filesRoot + path.sep)) throw new Error('Invalid stored coordinate');
  assertOrdinaryPath(file);
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw new Error('Not a regular media file');
  return { item, file, stat };
}
function streamFile(file, type, range, stat) {
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'app-ui://nest' };
  let start = 0, end = stat.size - 1, status = 200;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
    if (!match[1]) start = Math.max(0, stat.size - Number(match[2]));
    else { start = Number(match[1]); if (match[2]) end = Number(match[2]); }
    end = Math.min(end, stat.size - 1);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`; status = 206;
  }
  headers['Content-Length'] = String(Math.max(0, end - start + 1));
  if (!stat.size) return new Response(null, { headers });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status, headers });
}
function placeholder(item) {
  const label = (item.ext || item.kind || 'FILE').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"><rect width="360" height="240" fill="#303239"/><rect x="140" y="65" width="80" height="95" rx="8" fill="#41444d"/><path d="M152 86h56M152 101h46M152 116h50" stroke="#828692" stroke-width="4"/><text x="180" y="193" text-anchor="middle" fill="#bec2cd" font-family="sans-serif" font-size="18">${label}</text></svg>`, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } });
}
function registerProtocols() {
  protocol.handle('app-ui', request => {
    try {
      const url = new URL(request.url);
      const requested = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      if (url.hostname !== 'nest' || !uiFiles.has(requested)) return new Response('Not found', { status: 404 });
      const file = path.join(uiRoot, requested);
      return new Response(fs.readFileSync(file), { headers: { 'Content-Type': contentTypes[path.extname(file)], 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff' } });
    } catch { return new Response('Not found', { status: 404 }); }
  });
  protocol.handle('media', request => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'library') return new Response('Not found', { status: 404 });
      const { item, file, stat } = mediaFile(decodeURIComponent(url.pathname.slice(1)));
      const type = item.mime || 'application/octet-stream';
      const result = streamFile(file, type, request.headers.get('range'), stat);
      result.headers.set('Content-Security-Policy', item.ext === 'pdf'
        ? `default-src 'none'; style-src 'unsafe-inline' ${pdfViewerOrigin}; frame-src ${pdfViewerOrigin}; object-src media:; script-src 'none'`
        : "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      return result;
    } catch { return new Response('Not found', { status: 404 }); }
  });
  protocol.handle('thumb', async request => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'library') return new Response('Not found', { status: 404 });
      const { item, file, stat } = mediaFile(decodeURIComponent(url.pathname.slice(1)));

      if (!['video', 'document'].includes(item.kind) && !isImageItem(item)) return placeholder(item);
      const buffer = await thumbnailCache.get((item.contentHash||item.sha256)+':'+item.ext, async () => {
        let image;
        if (isImageItem(item)) return Buffer.from(await backgroundPool.run('thumbnail',{root:library.root,itemId:item.id},10));
        else try { image = await nativeImage.createThumbnailFromPath(file, { width: 640, height: 640 }); } catch { image = nativeImage.createFromPath(file); }
        if (!image || image.isEmpty()) return null;
        const size=image.getSize(),scale=Math.min(1,640/size.width,640/size.height);
        return image.resize({ width: Math.max(1,Math.round(size.width*scale)),height:Math.max(1,Math.round(size.height*scale)) }).toPNG();
      });
      if(!buffer)return placeholder(item);
      return new Response(buffer, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
    } catch { return new Response('Not found', { status: 404 }); }
  });
  protocol.handle('preview', async request => {
    try {const url=new URL(request.url);if(url.hostname!=='library')throw Error('Invalid origin');const owner=library,{item}=mediaFile(decodeURIComponent(url.pathname.slice(1)));if(!isImageItem(item))return new Response('Unsupported',{status:415});const raw=url.searchParams.get('scene')||'0';if(!/^\d{1,3}$/.test(raw)||Number(raw)>255)throw Error('Invalid image layer');const scene=Number(raw),buffer=await imagePreviewCache.get((item.contentHash||item.sha256)+':'+item.ext,scene,()=>backgroundPool.run('previewImage',{root:owner.root,itemId:item.id,scene},10));return new Response(buffer,{headers:{'Content-Type':'image/png','Cache-Control':'no-store','Access-Control-Allow-Origin':'app-ui://nest','X-Content-Type-Options':'nosniff'}});}catch{return new Response('Preview unavailable',{status:422});}
  });
}
async function analyzeImported(result,target=library,{automaticAI=true}={}){
  library.refresh();if(result.added?.length)library.clearMetadataHistory();
  analysisQueue.enqueue(result.added||[],target,automaticAI);
  if(automaticAI)aiService?.imported({added:(result.added||[]).filter(item=>!isImageItem(item)&&item.ext!=='wav')},target);
  return result;
}
async function prepareAIImage(item){return Buffer.from(await backgroundPool.run('aiImage',{root:library.root,itemId:item.id},10));}
let analysisNotifyTimer;
let bulkMutationBusy=false;
async function backgroundMutation(action,payload){
 if(bulkMutationBusy||aiService?.busy())throw new Error('진행 중인 메타데이터·AI 작업이 끝난 뒤 다시 시도해 주세요.');
 bulkMutationBusy=true;const paused=analysisQueue.paused,target=library,startedRevision=target.meta.revision;analysisQueue.pause(true);aiService.autoPaused=true;
 try{while(analysisQueue.running.size)await new Promise(resolve=>setTimeout(resolve,25));const result=await backgroundPool.run(action,{root:target.root,...payload},5);target.refresh();if(result.historyDropped)target.clearMetadataHistory();else if(result.history){target._undo.push(Buffer.from(result.history,'base64'));target._redo=[];while(target._undo.length>10||target.getHistoryInfo().bytes>64*1024*1024)target._undo.shift();}delete result.history;delete result.historyDropped;return result;}
 finally{try{if(action==='permanentlyDelete'){target.refresh();if(target.meta.revision!==startedRevision||target.db.prepare('SELECT 1 FROM permanent_deletions LIMIT 1').get())target.clearMetadataHistory();}}finally{if(['permanentlyDelete','disconnectFolder'].includes(action))for(const [key,job]of analysisQueue.pending)if(job.target===target&&!target._itemMap().get(job.id))analysisQueue.pending.delete(key);bulkMutationBusy=false;aiService.autoPaused=false;analysisQueue.pause(paused);aiService._drainAuto();}}
}
async function changeMetadataHistory(direction){const source=direction==='before'?library._undo:library._redo,target=direction==='before'?library._redo:library._undo,buffer=source.at(-1);if(buffer){const entry=JSON.parse(buffer.toString('utf8'));if(entry.items.length>1000&&Object.keys(entry).length===1){await backgroundMutation('applyHistory',{history:buffer.toString('base64'),direction});source.pop();target.push(buffer);return {changed:true,history:library.getHistoryInfo()};}}return direction==='before'?library.undoMetadata():library.redoMetadata();}
function scheduleAnalysisChanged(){if(analysisNotifyTimer)return;analysisNotifyTimer=setTimeout(()=>{analysisNotifyTimer=null;notifyChanged('analysis');},300);}
function notifyChanged(reason='api'){if(win&&!win.isDestroyed())win.webContents.send('nest:changed',{reason,revision:library.state.revision});}
function sendCommand(command){if(win&&!win.isDestroyed())win.webContents.send('nest:command',{command});}
function createMenu(){
 const command=(label,value,accelerator)=>({label,accelerator,click:()=>sendCommand(value)});
 Menu.setApplicationMenu(Menu.buildFromTemplate([
  {label:'파일',submenu:[command('자료 가져오기','import','CmdOrCtrl+O'),command('폴더 연결','import-folder'),command('새 폴더','new-folder','CmdOrCtrl+Shift+N'),{type:'separator'},command('백업 및 복구','backup'),{role:'quit',label:'종료'}]},
  {label:'편집',submenu:[{label:'실행 취소',accelerator:'CmdOrCtrl+Z',click:()=>win?.webContents.executeJavaScript("(() => { const el=document.activeElement; return !!el?.matches('input,textarea,[contenteditable=true]'); })()").then(text=>text?win.webContents.undo():sendCommand('undo'))},{label:'다시 실행',accelerator:'CmdOrCtrl+Shift+Z',click:()=>win?.webContents.executeJavaScript("(() => { const el=document.activeElement; return !!el?.matches('input,textarea,[contenteditable=true]'); })()").then(text=>text?win.webContents.redo():sendCommand('redo'))},{type:'separator'},{role:'cut',label:'잘라내기'},{role:'copy',label:'복사'},{label:'붙여넣기',accelerator:'CmdOrCtrl+V',click:()=>win?.webContents.executeJavaScript("(() => { const el=document.activeElement; if(el?.matches('input,textarea,[contenteditable=true]'))return 'text'; return document.querySelector('dialog[open]')?'dialog':'library'; })()").then(target=>{if(target==='text')win.webContents.paste();else if(target==='library')sendCommand('paste');})},{label:'모두 선택',accelerator:'CmdOrCtrl+A',click:()=>win?.webContents.executeJavaScript("(() => { const el=document.activeElement; return !!el?.matches('input,textarea,[contenteditable=true]'); })()").then(text=>text?win.webContents.selectAll():sendCommand('select-all'))}]},
  {label:'보기',submenu:[command('격자 보기','layout-grid'),command('목록 보기','layout-list'),command('정보 패널','toggle-inspector'),{type:'separator'},command('어두운 테마','theme-dark'),command('밝은 테마','theme-light')]},
  {label:'도구',submenu:[command('AI 검색 및 자동 태깅','ai'),command('웹 자료 수집','capture'),command('클립보드 수집','paste','CmdOrCtrl+Shift+V'),command('유사 및 중복 자료','similar'),command('브라우저·로컬 API 연결','integration'),command('플러그인 액션','plugins')]}
 ]));
}
function registerIPC() {
  const importAndAnalyze=async paths=>analyzeImported(await backgroundPool.run('import',{root:library.root,paths},5));
  function handle(name, fn) {
    ipcMain.handle(`nest:${name}`, async (event, ...args) => {
      if (!win || event.sender !== win.webContents || !event.senderFrame.url.startsWith('app-ui://nest/')) throw new Error('Unauthorized app frame');
      if(bulkMutationBusy&&!['snapshot','query','queryPage','queryIds','getItems','catalog','info','analysisStatus','getHistoryInfo','linkedFolderStatus','listPlugins','aiStatus','aiSetupStatus','aiSetupCancel','apiInfo','listBackups','reveal','openExternal','copyAPIToken'].includes(name))throw new Error('대량 메타데이터 작업을 처리 중입니다. 완료 후 다시 시도해 주세요.');
      if(aiSetup?.active&&['aiConfigure','aiCheck','aiStart','aiSearch'].includes(name))throw new Error('AI 설치가 끝난 뒤 다시 시도해 주세요.');
      return fn(...args);
    });
  }
  handle('snapshot', () => library.snapshot());
  handle('query', filters => library.query(filters || {}));
  handle('queryPage', (filters,page)=>backgroundPool.run('queryPage',{root:library.root,filters:filters||{},page:page||{}},20));
  handle('catalog',()=>backgroundPool.run('catalog',{root:library.root},20));
  handle('queryIds',(filters,range)=>backgroundPool.run('queryIds',{root:library.root,filters:filters||{},range:range||{}},20));
  handle('getItems',ids=>library.getItems(ids));
  handle('linkedFolderStatus',()=>{library.refresh();return {roots:library.meta.linkedFolders,busy:!!linkedController.active,pending:library.db.prepare("SELECT count(*) AS n FROM assets WHERE json_extract(data,'$.source.metadata.state')='pending'").get().n};});
  handle('scanLinkedFolders',async()=>{await linkedController.idle();return linkedController.tick();});
  handle('retryFileMetadata',async ids=>{const result=await linkedController.operation('retryFileMetadata',{ids});analysisQueue.resumePending();return result;});
  handle('relinkFolder',async id=>{const selection=await dialog.showOpenDialog(win,{title:'원본 폴더 다시 연결',properties:['openDirectory']});if(selection.canceled)return {canceled:true};assertLinkedSelection(selection.filePaths[0]);return linkedController.operation('relinkFolder',{id,source:selection.filePaths[0]});});
  handle('disconnectFolder',async id=>{aiService.guard();await linkedController.idle();const ids=library.db.prepare("SELECT id FROM assets WHERE json_extract(data,'$.source.rootId')=?").all(id).map(row=>row.id);const result=await backgroundMutation('disconnectFolder',{id,dbFile:aiService.dbFile});for(const itemId of ids){aiService.autoQueue.delete(itemId);analysisQueue.pending.delete(library.root+':'+itemId);}library.clearMetadataHistory();notifyChanged('linked-folder');return result;});
  handle('analysisStatus',()=>({...analysisQueue.status(),workers:backgroundPool.stats()}));
  handle('pauseAnalysis',paused=>analysisQueue.pause(paused));
  handle('updateSelection',async(ids,patch,options)=>{if(ids.length<=1000)return library.updateSelection(ids,patch,options);const result=await backgroundMutation('updateSelection',{ids,patch,options});return {changedCount:result.changedCount};});
  handle('setFolderItemOrder', (id, ids) => ids.length<=1000?library.setFolderItemOrder(id,ids):backgroundMutation('setFolderItemOrder',{folderId:id,ids}));
  handle('createFolder', value => library.createFolder(value));
  handle('updateFolder', (id, patch) => library.updateFolder(id, patch));
  handle('deleteFolder', id => library.deleteFolder(id));
  handle('createTagGroup', value => library.createTagGroup(value));
  handle('updateTagGroup', (id, patch) => library.updateTagGroup(id, patch));
  handle('deleteTagGroup', id => library.deleteTagGroup(id));
  handle('renameTag', (oldName, newName) => library.renameTag(oldName, newName));
  handle('mergeTags', (names, target) => library.mergeTags(names, target));
  handle('removeTags', names => library.removeTags(names));
  handle('createSmartFolder', value => library.createSmartFolder(value));
  handle('updateSmartFolder', (id, patch) => library.updateSmartFolder(id, patch));
  handle('deleteSmartFolder', id => library.deleteSmartFolder(id));
  handle('updateItems', (ids, patch) => library.updateItems(ids, patch));
  handle('trashItems', ids => ids.length<=1000?library.trashItems(ids):backgroundMutation('bulkTrash',{ids,trashed:true}));
  handle('restoreItems', ids => ids.length<=1000?library.restoreItems(ids):backgroundMutation('bulkTrash',{ids,trashed:false}));
  handle('permanentlyDelete',async ids=>{
    aiService.guard();
    await linkedController.idle();
    const result=await backgroundMutation('permanentlyDelete',{ids,dbFile:aiService.dbFile});
    for(const id of ids){aiService.autoQueue.delete(id);analysisQueue.pending.delete(library.root+':'+id);}
    let cacheWarning;for(const identity of result.cacheIdentities)try{await thumbnailCache.remove(identity);await imagePreviewCache.remove(identity);}catch{cacheWarning='일부 썸네일 캐시를 정리하지 못했습니다. 자료와 벡터의 영구 삭제는 완료됐습니다.';}
    notifyChanged('permanent-delete');return {deletedCount:result.deletedCount,cacheWarning};
  });
  handle('getHistoryInfo',()=>library.getHistoryInfo());
  handle('undoMetadata',()=>changeMetadataHistory('before'));
  handle('redoMetadata',()=>changeMetadataHistory('after'));
  handle('setAnnotations',(id,annotations)=>library.setAnnotations(id,annotations));
  handle('capture',async value=>analyzeImported(await captureService.capture(value)));
  handle('captureJobs',()=>captureQueue.list());
  handle('captureEnqueue',value=>captureQueue.enqueue(value));
  handle('findVideoAddress',url=>{
    const post=xVideoPost(checkedURL(url));
    if(!post)throw new Error('공개 X 영상 게시물의 주소를 입력해 주세요.');
    return resolveXVideo(post);
  });
  handle('copyVideoAddress',async url=>{
    if(!isPublicXMp4(url))throw new Error('복사할 X 영상 주소가 없습니다.');
    await clipboard.writeText(url);
  });
  handle('captureRetry',id=>captureQueue.retry(id));
  handle('captureCancel',id=>captureQueue.cancel(id));
  handle('pasteClipboard',async()=>analyzeImported(await captureService.capture(await readClipboardCapture(clipboard,nativeImage))));
  handle('findSimilar',async options=>{
    const settings=options||{};if(settings.analyze){const pending=library.db.prepare("SELECT data FROM assets WHERE trashedAt IS NULL AND (kind='image' OR ext IN ('psd','psb','heic','heif','tif','tiff','ai','eps','sketch','arw','cr2','cr3','nef','nrw','orf','raf','rw2','dng','pef','srw','sr2','srf','mos','kdc','dcr')) AND json_extract(data,'$.perceptualHash') IS NULL LIMIT 200").all().map(row=>JSON.parse(row.data));for(const item of pending){try{const metadata=await backgroundPool.run('inspect',{root:library.root,itemId:item.id},5);library.refresh();library.updateMediaMetadata(item.id,metadata);}catch{}}}
    return backgroundPool.run('similar',{root:library.root,options:settings},5);
  });
  handle('findExactDuplicates',()=>library.groupDuplicates().map(group=>group.filter(item=>!item.trashedAt)).filter(group=>group.length>1));
  handle('apiInfo',()=>({...localAPI.info(),...(apiError?{error:apiError}:{})}));
  handle('startAPI',async()=>{apiError=null;return localAPI.start(testMode?0:undefined);});
  handle('stopAPI',()=>localAPI.stop());
  handle('copyAPIToken',async()=>{await clipboard.writeText(localAPI.token);return true;});
  handle('listPlugins',()=>pluginManager.list());
  handle('runPlugin',(id,command,context)=>pluginManager.run(id,command,context));
  handle('aiStatus',()=>aiService.status());
  handle('aiSetupStatus',()=>aiSetup.status());
  handle('aiSetupStart',options=>aiSetup.start(options));
  handle('aiSetupCancel',()=>aiSetup.cancel());
  handle('aiSetupSource',kind=>{const urls={embedding:'https://huggingface.co/google/embeddinggemma-2',vision:'https://ollama.com/library/gemma4',runtime:'https://docs.ollama.com/macos'};if(!Object.hasOwn(urls,kind))throw Error('알 수 없는 안내입니다.');return shell.openExternal(urls[kind]);});
  handle('aiConfigure',patch=>aiService.saveConfig(patch));
  handle('aiCheck',()=>aiService.checkConnection());
  handle('aiStart',options=>aiService.startJob(options));
  handle('aiCancel',()=>aiService.cancel());
  handle('aiSearch',options=>aiService.search(options));
  handle('aiRelease',()=>aiService.release());
  handle('setSettings', patch => {
    const selected = {};
    for (const key of ['layout', 'thumbnailSize', 'sort', 'order', 'theme', 'inspectorVisible']) if (Object.hasOwn(patch || {}, key)) selected[key] = patch[key];
    if (library.setSettings) return library.setSettings(selected);
    return library.updateSettings(selected);
  });
  handle('info', () => ({ root: library.root, version: app.getVersion(), testMode, searchIndex:library.getSearchIndexInfo(),thumbnails:thumbnailCache.stats(),storage:library.getStorageInfo(),background:backgroundPool.stats() }));
  handle('listBackups', () => backupManager.list());
  handle('createBackup', () => backupManager.create(library));
  handle('restoreBackup', async id => {
    await linkedController.idle();
    if(captureQueue?.active||aiService?.busy()||analysisQueue.running.size||backgroundPool.stats().active)throw new Error('진행 중인 분석·가져오기 작업이 끝난 뒤 복구해 주세요.');
    const restored=backupManager.restore(id),relative=path.relative(dataRoot,restored.root).replace(/\\/g,'/');
    const settings=path.join(dataRoot,'library-location.json'),temporary=path.join(dataRoot,'library-location-'+crypto.randomUUID()+'.tmp');assertOrdinaryPath(settings);
    try{fs.writeFileSync(temporary,JSON.stringify({application:'nest-library-location',relative}),{flag:'wx'});fs.renameSync(temporary,settings);}catch(error){restored.close();throw error;}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
    library.close();library=restored;return {root:library.root,itemCount:library.count(),restored:true};
  });
  handle('inspectMedia', async id => { const {item,file}=mediaFile(id);const metadata=await backgroundPool.run('inspect',{root:library.root,itemId:item.id},10);library.refresh();if(Object.keys(metadata).length)library.updateMediaMetadata(id,metadata);return metadata; });
  handle('imageDetails',async id=>{const owner=library;mediaFile(id);const result=await backgroundPool.run('imageDetails',{root:owner.root,itemId:id},10);if(owner!==library)throw Error('라이브러리가 변경됐습니다.');owner.refresh();owner.updateMediaMetadata(id,result.metadata);return result;});
  handle('reanalyseImages',ids=>{if(!Array.isArray(ids)||ids.length<1||ids.length>1000)throw Error('1~1000개 이미지를 선택하세요.');const items=ids.map(id=>library.getItem(id));if(items.some(item=>!item||item.trashedAt||!isImageItem(item)))throw Error('현재 라이브러리의 이미지를 선택하세요.');for(const item of items)library.updateMediaMetadata(item.id,{analysisStatus:'pending',mediaError:null});analysisQueue.enqueue(items);notifyChanged('analysis');return {queued:items.length};});
  handle('recordMediaInfo', (id, values) => { mediaFile(id);const patch={};for(const key of ['width','height','duration','previewStatus'])if(Object.hasOwn(values||{},key))patch[key]=values[key];return library.updateMediaMetadata(id,patch); });
  handle('importFiles', async () => {
    const result = await dialog.showOpenDialog(win, { title: '자료 가져오기 — 원본 파일은 유지됩니다', defaultPath: path.join(projectRoot, 'samples'), properties: ['openFile', 'multiSelections'], filters: [{ name: '모든 파일', extensions: ['*'] }] });
    return result.canceled ? { added: [], duplicates: [], skipped: [] } : importAndAnalyze(result.filePaths);
  });
  handle('importFolder',async()=>{
    const selection=await dialog.showOpenDialog(win,{title:'폴더 연결 — 파일 복사 없이 추가·수정 자동 반영',defaultPath:path.join(projectRoot,'samples'),properties:['openDirectory']});
    if(selection.canceled)return {added:[],duplicates:[],skipped:[],folders:[]};
    assertLinkedSelection(selection.filePaths[0]);
    return linkedController.operation('connectFolder',{source:selection.filePaths[0]});
  });
  handle('importDropped', paths => {
    if (!Array.isArray(paths) || paths.length > 1000 || paths.some(value => typeof value !== 'string')) throw new Error('Invalid import selection');
    return importAndAnalyze(paths);
  });
  handle('reveal', id => { const { file } = mediaFile(id); shell.showItemInFolder(file); return true; });
  handle('openExternal', id => {
    const { file } = mediaFile(id);
    return shell.openPath(file).then(error => { if (error) throw new Error(error); return true; });
  });
  handle('exportMetadata', async () => {
    fs.mkdirSync(path.join(dataRoot, 'exports'), { recursive: true });
    const destination = path.join(dataRoot, 'exports', `library-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    // Fixed project-owned output prevents writes through an external save dialog.
    assertOrdinaryPath(destination);
    fs.writeFileSync(destination, JSON.stringify(library.snapshot(), null, 2), { flag: 'wx' });
    return { path: destination };
  });
}
function createWindow() {
  win = new BrowserWindow({ width: 1450, height: 930, minWidth: 1050, minHeight: 650, show: !testMode, backgroundColor: '#1b1d22', title: 'Nest Library', autoHideMenuBar: true, webPreferences: { preload: path.join(codeRoot, 'src', 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, plugins: true, backgroundThrottling: !testMode } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('app-ui://nest/')) event.preventDefault(); });
  win.loadURL('app-ui://nest/index.html');
}
function assertLinkedSelection(source){const {inside}=require('./linked-paths.cjs');if(inside(source,dataRoot)||inside(dataRoot,source))throw Error('앱 데이터 폴더와 겹치는 폴더는 연결할 수 없습니다.');}
app.whenReady().then(async () => {
  let libraryRoot=path.join(dataRoot,'library');const location=path.join(dataRoot,'library-location.json');assertOrdinaryPath(location);
  if(fs.existsSync(location)){const saved=JSON.parse(fs.readFileSync(location,'utf8'));if(saved.application!=='nest-library-location'||!/^restored-libraries\/[a-f0-9-]{36}$/.test(saved.relative))throw new Error('Invalid library selection');libraryRoot=path.join(dataRoot,saved.relative);}
  if(testMode&&process.env.NEST_TEST_LIBRARY){const fixtureRoot=path.resolve(process.env.NEST_TEST_LIBRARY);if(!fixtureRoot.startsWith(path.join(projectRoot,'work')+path.sep))throw new Error('Test fixture must be owned by this project');libraryRoot=fixtureRoot;}
  library = new Library(libraryRoot);
  backupManager=new BackupManager(dataRoot);
  imagePreviewCache=new ImagePreviewCache(path.join(dataRoot,'cache','image-previews'));
  thumbnailCache=new ThumbnailCache(path.join(dataRoot,'cache','thumbnails'));
  backgroundPool=new WorkerPool({size:2});
  seedLibrary(library, projectRoot);
  library.clearMetadataHistory();
  captureService=new CaptureService(dataRoot,()=>library,{screenshot:url=>captureWebPage(url,{BrowserWindow,session}),importer:(target,paths,options)=>backgroundPool.run('import',{root:target.root,paths,options},5)});
  captureService.cleanupInterruptedVideos();
  pluginManager=new PluginManager(projectRoot,()=>library);
  aiService=new AIService(dataRoot,()=>library,{prepareImage:prepareAIImage,searcher:payload=>backgroundPool.run('vectorSearch',payload,20),onChanged:notifyChanged});
  aiSetup=new AIInstaller(dataRoot,aiService);try{await aiSetup.restore();}catch(error){aiSetup.job={...aiSetup.job,state:'failed',message:error.message};}
  let deletionRecoveryError;
  try{aiService.guard();const recovered=await backgroundPool.run('permanentlyDelete',{root:library.root,dbFile:aiService.dbFile,recover:true},20);library.refresh();for(const identity of recovered.cacheIdentities){await thumbnailCache.remove(identity);await imagePreviewCache.remove(identity);}}catch(error){deletionRecoveryError=error.message;}
  analysisQueue=new AnalysisQueue(()=>library,backgroundPool,{onChanged:scheduleAnalysisChanged,onAnalyzed:(item,target)=>aiService.imported({added:[item]},target)});
  linkedController=new LinkedController(()=>library,backgroundPool,{blocked:()=>bulkMutationBusy,onChanged:notifyChanged,onResult:(result,target)=>{
    const items=[...result.added,...result.updated].filter(item=>!item.trashedAt&&!item.source?.missing);
    analysisQueue.enqueue(items.filter(item=>item.analysisStatus==='pending'),target);
    aiService.imported({added:items.filter(item=>item.analysisStatus!=='pending')},target);
  }});
  captureQueue=new CaptureQueue(dataRoot,()=>library,captureService,{onSaved:async result=>{await analyzeImported(result);notifyChanged();},processing:()=>({autoTag:aiService.config.autoTag,autoIndex:aiService.config.autoIndex,job:aiService.job?{action:aiService.job.action,total:aiService.job.total,done:aiService.job.completed,failed:aiService.job.failed}:null})});
  localAPI=new LocalAPI(dataRoot,()=>library,captureService,async result=>{await analyzeImported(result);notifyChanged();},captureQueue);
  if(localAPI.enabled)try{await localAPI.start(testMode?0:undefined);}catch(error){apiError=String(error.message);}
  registerProtocols(); registerIPC();
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url);
    const localScheme = ['app-ui:', 'media:', 'thumb:', 'preview:', 'devtools:','blob:','data:'].includes(url.protocol);
    const builtInPdf = url.protocol === 'chrome-extension:' && url.hostname === 'mhjfbmdgcfjbbpaeojofohoefgiehjai';
    const builtInResources = url.protocol === 'chrome:' && url.hostname === 'resources';
    callback({ cancel: !localScheme && !builtInPdf && !builtInResources });
  });
  createWindow();createMenu();
  if(deletionRecoveryError)win.webContents.once('did-finish-load',()=>dialog.showMessageBox(win,{type:'warning',message:'이전 영구 삭제 정리를 완료하지 못했습니다.',detail:deletionRecoveryError,buttons:['확인']}));
  analysisQueue.resumePending();
}).catch(error => { fs.writeFileSync(path.join(dataRoot, 'startup-error.log'), error.stack || String(error)); app.quit(); });
app.on('window-all-closed', () => app.quit());
let linkedQuitReady=false;
app.on('before-quit',event=>{if(!linkedQuitReady&&linkedController?.active){event.preventDefault();linkedController.close();linkedController.idle().catch(()=>{}).finally(()=>{linkedQuitReady=true;app.quit();});}});
app.on('will-quit', () => {clearTimeout(analysisNotifyTimer);linkedController?.close();aiSetup?.close();captureQueue?.close();analysisQueue?.close();backgroundPool?.close().catch(()=>{});aiService?.close();localAPI?.stop(true).catch(()=>{});library?.close();});
