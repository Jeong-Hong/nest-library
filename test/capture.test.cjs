const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {Library}=require('../src/store.cjs'),{CaptureService,similarImages}=require('../src/capture.cjs'),{LocalAPI}=require('../src/local-api.cjs');
const {CaptureQueue}=require('../src/capture-queue.cjs');
const {xVideoPost}=require('../src/x-video.cjs');
const videoFixture=require('./video-fixture.cjs');
const tmp=path.join(__dirname,'../work/test-fixtures');fs.mkdirSync(tmp,{recursive:true});
function fixture(){const root=fs.mkdtempSync(path.join(tmp,'capture-')),library=new Library(path.join(root,'library')),capture=new CaptureService(root,()=>library);return {root,library,capture};}
test('an X video permalink resolves the selected public MP4 and preserves the post URL',async(t)=>{
 const {library,capture}=fixture();
 t.after(()=>library.close());
 const post='https://x.com/test_user/status/1234567890123456789/video/2';
 const expected='https://video.twimg.com/test/high.mp4';
 const calls=[];
 const media=(variants,downloadInfo)=>({type:'video',video_info:{variants,downloadInfo}});
 const variant=(url,bitrate,content_type='video/mp4')=>({url,bitrate,content_type});
 const data={__typename:'Tweet',id_str:'1234567890123456789',mediaDetails:[
  media([variant('https://video.twimg.com/test/first.mp4',1000)]),
  {type:'photo'},
  media([
   variant('https://video.twimg.com/test/list.m3u8',9000,'application/x-mpegURL'),
   variant('https://video.twimg.com.invalid/test/foreign.mp4',9000),
   variant('https://video.twimg.com/test/low.mp4',100),
   variant(expected,200)
  ])
 ]};
 const mp4=Buffer.from('00000018667479706d703432000000006d70343269736f6d','hex');
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const url=new URL(input);
  calls.push(url);
  assert.equal(options.redirect,'error');
  if(url.hostname==='cdn.syndication.twimg.com'){
   assert.equal(url.searchParams.get('id'),data.id_str);
   return Response.json(data);
  }
  assert.equal(url.href,expected);
  const response=new Response(mp4,{headers:{'Content-Type':'video/mp4'}});
  Object.defineProperty(response,'url',{value:expected});
  return response;
 });
 assert.deepEqual(xVideoPost('https://twitter.com/i/web/status/'+data.id_str),{id:data.id_str,index:0});
 assert.equal(xVideoPost('https://x.com.invalid/i/status/'+data.id_str),null);
 const result=await capture.capture({mode:'video',url:post});
 const [item]=result.added;
 assert.equal(item.url,post);assert.equal(item.ext,'mp4');assert.equal(item.kind,'video');
 assert.deepEqual(fs.readFileSync(library.resolveItemFile(item.id)),mp4);
 assert.equal(calls.length,2);
 data.mediaDetails[2].video_info.downloadInfo={allowDownload:false};
 await assert.rejects(capture.capture({mode:'video',url:post}),/다운로드를 허용하지/);
 data.possibly_sensitive=true;
 await assert.rejects(capture.capture({mode:'video',url:post}),/공개 조회/);
 assert.equal(calls.length,4);assert.equal(library.count(),1);
});
test('video capture saves original bytes and handles retry, deduplication, cancellation and invalid payloads',async()=>{
 const {root,library,capture}=fixture(),getLibrary=()=>library;
 const queue=new CaptureQueue(root,getLibrary,capture,{autoStart:false});
 let ready=false,signalStreaming;
 const streaming=new Promise(resolve=>{signalStreaming=resolve;});
 const server=http.createServer((req,res)=>{
  if(req.url==='/redirect'){res.writeHead(302,{Location:'/clip?download=1'}).end();return;}
  if(req.url==='/wrong.mp4'){res.writeHead(200,{'Content-Type':'video/mp4'}).end('<html>not a video</html>');return;}
  if(req.url==='/partial'){res.writeHead(206,{'Content-Type':'video/webm','Content-Range':'bytes 0-12/500'}).end(videoFixture.subarray(0,13));return;}
  if(req.url==='/large'){res.writeHead(200,{'Content-Type':'video/webm','Content-Length':2**31+1}).end();return;}
  if(!ready){res.writeHead(503).end();return;}
  res.writeHead(200,{'Content-Type':'application/octet-stream'});
  if(req.url==='/slow'){res.write(videoFixture);signalStreaming();return;}
  // Split the signature across writes and send a chunked, extensionless response.
  res.write(videoFixture.subarray(0,2));
  setImmediate(()=>res.end(videoFixture.subarray(2)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const folder=library.createFolder({name:'동영상'});
  const input={mode:'video',url:origin+'/redirect',sourcePageUrl:origin+'/page',title:'테스트 영상',folderId:folder.id,tags:['영상']};
  const job=queue.enqueue(input);await queue.drain();
  assert.match(queue.get(job.id).error,/503/);
  ready=true;queue.retry(job.id);await queue.drain();
  const saved=queue.get(job.id);assert.equal(saved.state,'saved',saved.error);
  const item=library.getItem(saved.result.ids[0]);
  assert.equal(item.ext,'webm');assert.equal(item.kind,'video');assert.equal(item.name,input.title);
  assert.equal(item.url,input.sourcePageUrl);assert.match(item.notes,/영상 출처: .*\/redirect/);
  assert.deepEqual(item.folderIds,[folder.id]);assert.deepEqual(item.tags,['영상']);
  assert.deepEqual(fs.readFileSync(library.resolveItemFile(item.id)),videoFixture);
  const duplicate=await capture.capture({...input,url:origin+'/clip'});assert.equal(duplicate.duplicates.length,1);
  await assert.rejects(capture.capture({mode:'video',url:origin+'/wrong.mp4'}),/직접 주소/);
  await assert.rejects(capture.capture({mode:'video',url:origin+'/list.m3u8'}),/직접 주소/);
  await assert.rejects(capture.capture({mode:'video',url:origin+'/partial'}),/전체 영상/);
  await assert.rejects(capture.capture({mode:'video',url:origin+'/large'}),/2 GiB/);
  const cancelled=queue.enqueue({mode:'video',url:origin+'/slow'}),draining=queue.drain();
  await streaming;queue.cancel(cancelled.id);await draining;
  assert.equal(queue.get(cancelled.id).state,'cancelled');assert.equal(library.count(),1);
  assert.deepEqual(fs.readdirSync(capture.root),[]);
 }finally{
  queue.close();library.close();server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});
test('bookmark and clipboard text/image capture copy content into own library and keep sources',async()=>{const {library,capture}=fixture();const a=await capture.capture({url:'https://example.com/reference',title:'참조',mode:'bookmark'});assert.equal(library.getItem(a.added[0].id).url,'https://example.com/reference');const b=await capture.capture({mode:'text',text:'한글 메모\n<script>inert</script>'});assert.ok(fs.readFileSync(library.resolveItemFile(b.added[0].id),'utf8').includes('<script>'));await assert.rejects(capture.capture({mode:'bookmark',url:'file:///C:/Windows'}));await assert.rejects(capture.capture({mode:'image',imageData:'not-image'}));library.close();});
test('real HTTP download is bounded, deduplicated and records URL without retaining incoming scratch',async()=>{const {library,capture}=fixture();const server=http.createServer((req,res)=>{res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="10"><rect width="12" height="10" fill="red"/></svg>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/fixture.svg';try{const result=await capture.capture({mode:'download',url});assert.equal(result.added.length,1);assert.equal(library.getItem(result.added[0].id).url,url);const duplicate=await capture.capture({mode:'download',url});assert.equal(duplicate.duplicates.length,1);assert.deepEqual(fs.readdirSync(capture.root),[]);}finally{server.close();library.close();}});
test('authenticated loopback API exposes paged queries and bounded capture, rejecting unknown and unauthenticated changes',async()=>{const {root,library,capture}=fixture(),api=new LocalAPI(root,()=>library,capture);await api.start(0);const {url,token}=api.info(),headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};try{assert.equal((await fetch(url+'/api/status')).status,401);assert.equal((await fetch(url+'/api/status',{headers:{Authorization:'Bearer '+'é'.repeat(64)}})).status,401);assert.equal((await fetch(url+'/api/status',{headers:{...headers,Origin:'https://example.com'}})).status,403);const result=await fetch(url+'/api/capture',{method:'POST',headers,body:JSON.stringify({mode:'text',text:'API 검증 자료'})});assert.equal(result.status,200);const query=await (await fetch(url+'/api/items?search=API&limit=10',{headers})).json();assert.equal(query.total,1);assert.equal((await fetch(url+'/api/items/update',{method:'POST',headers,body:JSON.stringify({ids:[query.items[0].id],patch:{fileName:'../outside'}})})).status,400);}finally{await api.stop();library.close();}});
test('visual duplicate candidates combine real perceptual metrics with color/aspect checks',()=>{const base={kind:'image',trashedAt:null,width:100,height:100,perceptualHash:'0123456789abcdef',dominantColor:'#ee2200'},items=[{...base,id:'a'},{...base,id:'b',perceptualHash:'0123456789abcdee'},{...base,id:'different-color',dominantColor:'#0022ff'},{...base,id:'different-aspect',width:500}];const result=similarImages(items);assert.equal(result.analyzed,4);assert.equal(result.groups.length,1);assert.deepEqual(result.groups[0].items.map(x=>x.id),['a','b']);});
