'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {_electron}=require('playwright-core'),sharp=require('sharp'),{waitFor}=require('./wait.cjs'),metadata=require('../src/file-metadata.cjs');sharp.cache({files:0});
const root=path.resolve(__dirname,'..'),version=require('../package.json').version,packaged=process.argv.includes('--packaged'),run='linked-'+Date.now();
const base=path.join(root,'work/test-fixtures');fs.mkdirSync(base,{recursive:true});const fixture=fs.mkdtempSync(path.join(base,'linked-ui-')),source=path.join(fixture,'Photos');fs.mkdirSync(source);
const out=path.join(root,'work/verification');fs.mkdirSync(out,{recursive:true});
const env={...process.env,NEST_TEST_MODE:'1',NEST_TEST_RUN:run,NEST_TEST_PROJECT_ROOT:root,TEMP:path.join(root,'work/tmp'),TMP:path.join(root,'work/tmp')};delete env.ELECTRON_RUN_AS_NODE;
const results=[],errors=[];let app,page;
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
async function image(file,color='#c24c81'){await sharp({create:{width:80,height:60,channels:3,background:color}}).jpeg().toFile(file);}
async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
async function snapshot(){return page.evaluate(()=>library.snapshot());}
async function choose(directory){await app.evaluate(({dialog},directory)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[directory]});},directory);}
async function main(){
  const first=path.join(source,'First.jpg');await image(first);const originalHash=hash(first),pixels=await sharp(first).raw().toBuffer();
  const executablePath=packaged?(process.platform==='darwin'?path.join(root,'desktop-mac-arm64-v'+version,'Nest Library.app/Contents/MacOS/NestLibrary'):path.join(root,'desktop-v'+version,'NestLibrary.exe')):require('electron');
  app=await _electron.launch({executablePath,args:packaged?[]:[root],env,timeout:30000});page=await app.firstWindow();await page.waitForURL('app-ui://nest/index.html');page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(15000);
  await waitFor(page,async()=>!!window.library&&(await library.catalog()).itemCount===12);
  const info=await page.evaluate(()=>library.info()),copies=fs.readdirSync(path.join(info.root,'files')).length;let linkedRoot,id;
  await check('connect button registers original folder, asynchronously displays originals and creates no file copies',async()=>{
    await choose(source);await page.click('#import-folder-button');
    await waitFor(page,async()=> (await library.snapshot()).items.some(item=>item.source));const state=await snapshot();linkedRoot=state.linkedFolders[0].id;id=state.items.find(item=>item.source).id;
    assert.equal(state.items.find(item=>item.id===id).source.relativePath,'First.jpg');assert.equal(hash(first),originalHash);assert.equal(fs.readdirSync(path.join(info.root,'files')).length,copies);
    await page.click('#card-'+id);await page.locator('#linked-source-info').waitFor();
    await waitFor(page,id=>document.querySelector('#card-'+id+' img')?.naturalWidth>0,id);
  });
  await check('inspector saves Korean tags, rating and notes into the actual original with clear saved state',async()=>{
    await page.fill('#field-tags','원본 태그, 고양이');await page.fill('#field-notes','폴더 연결 메모');await page.locator('#field-rating button').nth(3).click();await page.click('#inspector-save');
    await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.source.metadata.state==='saved',id);
    const saved=await metadata.read(first);assert.deepEqual(saved.tags,['원본 태그','고양이']);assert.equal(saved.rating,4);assert.equal(saved.notes,'폴더 연결 메모');assert.deepEqual(await sharp(first).raw().toBuffer(),pixels);
    await waitFor(page,()=>document.querySelector('#file-metadata-status')?.textContent.includes('원본에 저장함'));assert.deepEqual(fs.readdirSync(source),['First.jpg']);
  });
  await check('new files appear automatically and external renames preserve item identity and tags',async()=>{
    await image(path.join(source,'Second.jpg'),'#367ca2');await waitFor(page,async()=> (await library.snapshot()).items.filter(item=>item.source).length===2);
    fs.renameSync(first,path.join(source,'Renamed.jpg'));await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.source.relativePath==='Renamed.jpg',id);
    const current=(await snapshot()).items.find(item=>item.id===id);assert.deepEqual(current.tags,['원본 태그','고양이']);assert.equal(current.rating,4);
  });
  await check('unavailable source files remain in the catalog and reappear without losing metadata',async()=>{
    fs.renameSync(path.join(source,'Renamed.jpg'),path.join(fixture,'holding.jpg'));await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.source.missing===true,id);
    await page.click('#card-'+id);await waitFor(page,()=>document.querySelector('#file-metadata-status')?.textContent.includes('원본 파일 없음'));
    fs.renameSync(path.join(fixture,'holding.jpg'),path.join(source,'Renamed.jpg'));await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.source.missing===false,id);
  });
  await check('unsupported original metadata is explicitly shown and stored only in the app',async()=>{
    const svg=path.join(source,'Unsupported.svg');fs.writeFileSync(svg,'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');const before=hash(svg);
    await waitFor(page,async()=> (await library.snapshot()).items.some(item=>item.source&&item.ext==='svg'));const unsupported=(await snapshot()).items.find(item=>item.source&&item.ext==='svg');await page.click('#card-'+unsupported.id);
    assert.match(await page.locator('#file-metadata-status').textContent(),/앱에만/);await page.fill('#field-tags','앱 보관');await page.click('#inspector-save');await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.tags.includes('앱 보관'),unsupported.id);assert.equal(hash(svg),before);
  });
  const moved=path.join(fixture,'MovedPhotos');
  await check('disconnected drives are distinguished from deleted files and folder management reconnects the source',async()=>{
    fs.renameSync(source,moved);await waitFor(page,async()=> (await library.linkedFolderStatus()).roots[0]?.status==='offline');await choose(moved);
    await page.click('#library-tools-button');await page.click('#linked-folders-button');await page.click('[data-linked-action="relink"]');
    await waitFor(page,async expected=>(await library.linkedFolderStatus()).roots[0]?.path===expected,moved);
    await page.click('#dialog-submit');await waitFor(page,async id=>(await library.snapshot()).items.find(item=>item.id===id)?.source.missing===false,id);
  });
  await check('app permanent removal preserves the source image and does not rediscover its excluded path',async()=>{
    await page.click('#card-'+id);await page.keyboard.press('Delete');await page.click('#nav-trash');await page.click('#card-'+id);await page.keyboard.press('Delete');await page.click('#confirm-permanent-delete-button');
    await waitFor(page,async id=>!(await library.snapshot()).items.some(item=>item.id===id),id);assert.ok(fs.existsSync(path.join(moved,'Renamed.jpg')));
    await page.evaluate(()=>library.scanLinkedFolders());assert.equal((await snapshot()).items.filter(item=>item.source).length,2);await page.click('#nav-all');
  });
  await check('connection management explains metadata storage and disconnect preserves every original',async()=>{
    await page.click('#library-tools-button');await page.click('#linked-folders-button');assert.match(await page.locator('#dialog-body').textContent(),/복사하지 않고/);
    await page.locator('#linked-folders-list').waitFor();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const png=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage({x:0,y:0,width:1450,height:930},{stayHidden:true,stayAwake:true})).toPNG().toString('base64'));fs.writeFileSync(path.join(out,packaged?'linked-folders-packaged.png':'linked-folders-ui.png'),Buffer.from(png,'base64'));
    await waitFor(page,async()=>!(await library.analysisStatus()).active);await page.click('[data-linked-action="disconnect"]');await page.click('#dialog-submit');
    await waitFor(page,async()=> (await library.linkedFolderStatus()).roots.length===0);assert.deepEqual(fs.readdirSync(moved).sort(),['Renamed.jpg','Second.jpg','Unsupported.svg']);
  });
  assert.deepEqual(errors,[]);const report={version,packaged,passed:results.length,results,errors};fs.writeFileSync(path.join(out,packaged?'linked-folders-packaged-results.json':'linked-folders-ui-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await app?.close();await metadata.close();assert.ok(fixture.startsWith(base+path.sep+'linked-ui-'));fs.rmSync(fixture,{recursive:true,force:true});});
