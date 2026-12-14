const {waitFor}=require('./wait.cjs');
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {_electron}=require('playwright-core'),{encodePNG}=require('../src/media.cjs');
const videoFixture=require('./video-fixture.cjs');
const root=path.resolve(__dirname,'..'),out=path.join(root,'work/verification'),env={...process.env,NEST_TEST_MODE:'1',NEST_TEST_RUN:'capture-ui-'+Date.now()};delete env.ELECTRON_RUN_AS_NODE;
let app,page,server;const errors=[],results=[];async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS '+name);}
async function main(){
 server=http.createServer((req,res)=>{if(req.url==='/video'){res.writeHead(200,{'Content-Type':'video/webm'}).end(videoFixture);return;}res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Own capture fixture</title><body style="margin:0;background:#2455b8;height:1500px;color:white"><h1>Own web capture fixture</h1></body>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const packaged=process.env.NEST_CAPTURE_TEST_PACKAGED==='1';
 const executable=packaged?path.join(root,'desktop-v'+require('../package.json').version,'NestLibrary.exe'):path.join(root,'node_modules/electron/dist/electron.exe');
 app=await _electron.launch({executablePath:executable,args:packaged?[]:[root],env});page=await app.firstWindow();await page.waitForURL('app-ui://nest/index.html');page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));await waitFor(page,()=>document.querySelectorAll('.item-card').length===12);
 await waitFor(page,async()=>{const status=await library.analysisStatus();return status.queued===0&&status.active===0&&status.workers.active===0;});
 await check('web bookmark and separate sandbox page screenshot preserve their source URLs',async()=>{
  const a=await page.evaluate(url=>library.capture({mode:'bookmark',url,title:'Own bookmark'}),url);assert.equal(a.added.length,1);
  const b=await page.evaluate(url=>library.capture({mode:'screenshot',url}),url);assert.equal(b.added.length,1);const item=(await page.evaluate(()=>library.snapshot())).items.find(x=>x.id===b.added[0].id);assert.equal(item.ext,'png');assert.equal(item.width,1280);assert.ok(item.height>=1500);assert.equal(item.url,url+'/');
 });
 const pixels=Buffer.alloc(64*48*4);for(let y=0;y<48;y++)for(let x=0;x<64;x++){const i=(y*64+x)*4;pixels[i]=x*3;pixels[i+1]=y*4;pixels[i+2]=80;pixels[i+3]=255;}const png=encodePNG({width:64,height:48,data:pixels});
 await check('current Electron ClipboardItems import a browser PNG and URL without inventing removed APIs',async()=>{
  assert.deepEqual(await app.evaluate(({clipboard})=>({readImage:typeof clipboard.readImage,read:typeof clipboard.read})),{readImage:'undefined',read:'function'});
  await app.evaluate(({clipboard,ClipboardItem},bytes)=>{clipboard.read=async()=>[new ClipboardItem({'image/png':new Blob([Buffer.from(bytes)],{type:'image/png'}),'text/plain':'https://example.com/accompanying-image-url'})];clipboard.readText=async()=>'';},Array.from(png));await page.locator('#paste-button').click();await waitFor(page,()=>document.querySelector('#status-count').textContent.includes('15'));
  await app.evaluate(({clipboard,ClipboardItem})=>{clipboard.read=async()=>[new ClipboardItem({'text/plain':'https://example.com/own-clipboard-bookmark'})];});await page.locator('#paste-button').click();await waitFor(page,()=>document.querySelector('#status-count').textContent.includes('16'));
  const items=(await page.evaluate(()=>library.snapshot())).items;assert.ok(items.some(item=>item.name==='클립보드 이미지'&&item.ext==='png'));assert.ok(items.some(item=>item.url==='https://example.com/own-clipboard-bookmark'));
 });
 await check('Ctrl+V on the library imports text while editable fields keep native paste',async()=>{
  await app.evaluate(({clipboard,ClipboardItem,BrowserWindow})=>{clipboard.read=async()=>[new ClipboardItem({'text/plain':'한국어 웹 복사 메모'})];globalThis.textPasteCount=0;BrowserWindow.getAllWindows()[0].webContents.paste=()=>{globalThis.textPasteCount++;};});
  await page.evaluate(()=>document.activeElement.blur());await page.keyboard.press('Control+v');await waitFor(page,()=>document.querySelector('#status-count').textContent.includes('17'));
  const item=(await page.evaluate(()=>library.snapshot())).items.find(item=>item.name==='한국어 웹 복사 메모');assert.ok(item);const info=await page.evaluate(()=>library.info());assert.equal(fs.readFileSync(path.join(info.root,'files',item.fileName),'utf8'),'한국어 웹 복사 메모');
  await page.locator('#search-input').focus();await app.evaluate(async({Menu})=>{const edit=Menu.getApplicationMenu().items.find(item=>item.label==='편집');const paste=edit.submenu.items.find(item=>item.label==='붙여넣기');if(paste.accelerator!=='CmdOrCtrl+V')throw new Error('Wrong native paste shortcut');paste.click();});const deadline=Date.now()+3000;while(!await app.evaluate(()=>globalThis.textPasteCount)&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));assert.equal(await app.evaluate(()=>globalThis.textPasteCount),1);assert.equal((await page.evaluate(()=>library.snapshot())).items.length,17);
  await app.evaluate(({clipboard})=>{globalThis.tokenCopied=false;clipboard.writeText=async()=>{await new Promise(resolve=>setTimeout(resolve,50));globalThis.tokenCopied=true;};});await page.evaluate(()=>library.copyAPIToken());assert.equal(await app.evaluate(()=>globalThis.tokenCopied),true);
 });
 await check('similarity detects independently encoded image variants and preserves files during soft trash',async()=>{
  pixels[0]=2;const png2=encodePNG({width:64,height:48,data:pixels});const imported=await page.evaluate(imageData=>library.capture({mode:'image',imageData,title:'Own variant'}),png2.toString('base64'));const id=imported.added[0].id;
  await waitFor(page,async id=>!!(await library.getItems([id]))[0]?.perceptualHash,id);
  const visual=await page.evaluate(()=>library.findSimilar({maxDistance:6}));assert.ok(visual.groups.some(g=>g.items.some(x=>x.id===id)&&g.items.length>=2));assert.ok(visual.analyzed>=2);
  const pending=(await page.evaluate(()=>library.snapshot())).items.filter(x=>x.kind==='image'&&!x.trashedAt&&!x.perceptualHash).length;assert.equal(visual.unprocessed,pending);
  const item=(await page.evaluate(()=>library.snapshot())).items.find(x=>x.id===id),info=await page.evaluate(()=>library.info());const file=path.join(info.root,'files',item.fileName);assert.ok(fs.existsSync(file));await page.evaluate(id=>library.trashItems([id]),id);assert.ok(fs.existsSync(file));assert.ok(!(await page.evaluate(()=>library.findSimilar({}))).groups.some(g=>g.items.some(x=>x.id===id)));
 });
 await check('loopback API UI starts, refreshes imported data in the app, and stops',async()=>{
  await page.locator('#integration-button').click();await page.locator('#start-api-button').click();await waitFor(page,()=>document.getElementById('stop-api-button')&&!document.getElementById('stop-api-button').disabled);
  const info=await page.evaluate(()=>library.apiInfo());assert.equal(info.running,true);const response=await fetch(info.url+'/api/capture',{method:'POST',headers:{Authorization:'Bearer '+info.token,'Content-Type':'application/json'},body:JSON.stringify({mode:'text',text:'Own live API capture '+Date.now()})});assert.equal(response.status,200);
  await page.locator('#stop-api-button').click();await waitFor(page,()=>!document.getElementById('start-api-button').disabled);assert.equal((await page.evaluate(()=>library.apiInfo())).running,false);
  await page.locator('#dialog-cancel').click();await page.locator('#search-input').fill('Own live API capture');await waitFor(page,()=>document.querySelectorAll('.item-card').length===1);
 });
 await check('pasted video URL downloads in the queue and plays from the library',async()=>{
  await page.locator('#capture-button').click();
  await page.locator('#capture-mode').selectOption('video');
  assert.equal(await page.locator('#dialog-submit').textContent(),'영상 다운로드');
  await page.locator('#capture-url').fill(url+'/video');
  await page.locator('#capture-title').fill('Own captured video');
  await page.locator('#capture-tags').fill('video-fixture');
  await page.locator('#dialog-submit').click();
  await page.locator('#form-dialog').waitFor({state:'hidden'});
  await page.locator('#capture-queue-dialog').waitFor({state:'visible'});
  const videoJob=page.locator('.capture-job').filter({hasText:'Own captured video'});
  await videoJob.getByText('저장 완료',{exact:false}).waitFor();
  await page.locator('#capture-queue-dialog').getByRole('button',{name:'닫기'}).click();
  await page.locator('#search-input').fill('Own captured video');
  const card=page.locator('.item-card').filter({hasText:'Own captured video'});
  await card.dblclick();
  await waitFor(page,()=>document.querySelector('#preview-content video')?.readyState>=1);
  const item=(await page.evaluate(()=>library.snapshot())).items.find(i=>i.name==='Own captured video');
  assert.equal(item.url,url+'/video');assert.equal(item.kind,'video');assert.deepEqual(item.tags,['video-fixture']);
  const video=page.locator('#preview-content video');
  assert.equal(await video.evaluate(element=>element.videoWidth),32);
  assert.equal(await video.evaluate(element=>element.duration),1);
  await page.locator('#preview-close').click();
 });
 await check('a webpage submitted as video shows its failure in the automatically opened queue',async()=>{
  await page.locator('#capture-button').click();
  await page.locator('#capture-mode').selectOption('video');
  await page.locator('#capture-url').fill(url+'/webpage');
  await page.locator('#capture-title').fill('Own webpage as video');
  await page.locator('#dialog-submit').click();
  const job=page.locator('.capture-job').filter({hasText:'Own webpage as video'});
  await job.getByText('웹 페이지가 열렸습니다.',{exact:false}).waitFor();
  await page.locator('#capture-queue-dialog').getByRole('button',{name:'닫기'}).click();
 });
 await check('public X address lookup displays and copies the MP4 URL without queueing a download',async()=>{
  const post='https://x.com/test/status/1234567890123456789/video/1';
  const expected='https://video.twimg.com/example/clip.mp4';
  await app.evaluate(({clipboard},mp4)=>{
   const original=globalThis.fetch;
   globalThis.fetch=(input,options)=>{
    const address=new URL(input);
    if(address.hostname!=='cdn.syndication.twimg.com')return original(input,options);
    return Promise.resolve(Response.json({__typename:'Tweet',id_str:address.searchParams.get('id'),mediaDetails:[{type:'video',video_info:{variants:[{url:mp4,content_type:'video/mp4'}]}}]}));
   };
   clipboard.writeText=async text=>{globalThis.copiedVideoAddress=text;};
  },expected);
  const before=await page.evaluate(async()=>(await library.captureJobs()).jobs.length);
  await page.locator('#capture-button').click();
  await page.locator('#capture-mode').selectOption('video');
  await page.locator('#capture-url').fill(post);
  await page.locator('#find-video-address').click();
  await waitFor(page,value=>document.querySelector('#capture-video-address')?.value===value,expected);
  assert.equal(await page.locator('#capture-video-address').inputValue(),expected);
  await page.locator('#copy-video-address').click();
  await page.getByText('주소를 복사했습니다.',{exact:true}).waitFor();
  assert.equal(await app.evaluate(()=>globalThis.copiedVideoAddress),expected);
  assert.equal(await page.evaluate(async()=>(await library.captureJobs()).jobs.length),before);
  await page.locator('#capture-url').fill(url+'/video');
  await page.locator('#capture-video-address').waitFor({state:'hidden'});
  await page.locator('#dialog-cancel').click();
 });
 assert.deepEqual(errors,[]);
}
main().then(()=>fs.writeFileSync(path.join(out,'capture-ui-results.json'),JSON.stringify({passed:true,results,errors},null,2))).catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'capture-ui-results.json'),JSON.stringify({passed:false,results,errors,failure:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(app)await app.close();if(server)await new Promise(r=>server.close(r));});
