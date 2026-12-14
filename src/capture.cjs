'use strict';
const {isImageItem}=require('./image-formats.cjs');
const {downloadVideo}=require('./video-download.cjs');
const {xVideoPost,resolveXVideo}=require('./x-video.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function checkedURL(input){const url=new URL(input);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>8192)throw new Error('HTTP/HTTPS 주소를 입력해 주세요.');return url.href;}
class CaptureService{
 constructor(dataRoot,getLibrary,{screenshot,importer}={}){this.root=path.join(dataRoot,'incoming');this.getLibrary=getLibrary;this.screenshot=screenshot;this.importer=importer;fs.mkdirSync(this.root,{recursive:true});}
 guard(){let p=path.parse(this.root).root;for(const part of this.root.slice(p.length).split(path.sep).filter(Boolean)){p=path.join(p,part);if(fs.lstatSync(p).isSymbolicLink())throw new Error('Capture directory links are forbidden');}}
 cleanupVideoDirectory(directory) {
   this.guard();
   if (!fs.lstatSync(directory).isDirectory()) return;
   for (const name of fs.readdirSync(directory)) {
     if (/^(download\.part|original\.(mp4|mov|webm|mkv|avi))$/.test(name)) fs.rmSync(path.join(directory, name), {force:true});
   }
   fs.rmdirSync(directory);
 }
 cleanupInterruptedVideos() {
   try { this.guard(); } catch { return; }
   for (const entry of fs.readdirSync(this.root, {withFileTypes:true})) {
     if (entry.isDirectory() && /^video-[a-zA-Z0-9]{6}$/.test(entry.name)) {
       try { this.cleanupVideoDirectory(path.join(this.root, entry.name)); } catch {}
     }
   }
 }
 async captureVideo(target, {url,title,tags,folderId,sourcePageUrl}, signal) {
   if (!url) throw new Error('영상 파일 주소가 필요합니다.');
   const directory=fs.mkdtempSync(path.join(this.root,'video-'));
   try {
     const post=xVideoPost(url);
     const source=post?await resolveXVideo(post,signal):url;
     const downloaded=await downloadVideo(source,directory,{signal,checkedURL,directOnly:!!post});
     signal?.throwIfAborted();
     if (target!==this.getLibrary()) throw new Error('수집 중 라이브러리가 변경됐습니다.');
     const options={
       folderId,tags,
       metadata:{
         name:(title||(post?'X 영상 '+post.id:downloaded.title)).trim()||'수집한 영상',
         url:sourcePageUrl||url,
         notes:[sourcePageUrl&&sourcePageUrl!==url?'페이지 출처: '+sourcePageUrl:'','영상 출처: '+url].filter(Boolean).join('\n')
       }
     };
     const result=await (this.importer?this.importer(target,[downloaded.file],options):target.importFiles([downloaded.file],options));
     if (!result.added.length && !result.duplicates.length) throw new Error(result.skipped[0]?.reason||'영상을 라이브러리에 저장하지 못했습니다.');
     target.refresh?.();
     return result;
   } finally {
     // A locked temporary file can be removed at the next app startup.
     try { this.cleanupVideoDirectory(directory); } catch {}
   }
 }
 async capture({url='',title='',mode='bookmark',imageData,text='',folderId=null,tags=[],sourcePageUrl='',sourceImageUrl=''}={}, {signal,library:owner}={}){
   const target=owner||this.getLibrary();signal?.throwIfAborted();if(sourcePageUrl)sourcePageUrl=checkedURL(sourcePageUrl);if(sourceImageUrl)sourceImageUrl=checkedURL(sourceImageUrl);
   this.guard();if(url)url=checkedURL(url);if(!['bookmark','download','video','screenshot','image','text'].includes(mode))throw new Error('Unknown capture mode');
   if(typeof title!=='string'||title.length>255)throw new Error('Title must be at most 255 characters');
   if(mode==='video')return this.captureVideo(target,{url,title,folderId,tags,sourcePageUrl},signal);
   let bytes,ext='txt';
   if(mode==='text'){if(typeof text!=='string'||!text.trim()||Buffer.byteLength(text)>1024*1024)throw new Error('텍스트는 1 MiB 이하로 입력해 주세요.');bytes=Buffer.from(text);title=title||text.trim().split(/\r?\n/)[0].slice(0,255);}
   else if(mode==='bookmark'){if(!url)throw new Error('주소가 필요합니다.');bytes=Buffer.from((title||new URL(url).hostname)+'\n'+url+'\n');}
   else if(mode==='image'){if(typeof imageData!=='string'||imageData.length>28e6)throw new Error('Clipboard/capture image limit: 20 MiB');bytes=Buffer.from(imageData.replace(/^data:image\/png;base64,/,''),'base64');if(bytes.length>20*1024*1024)throw new Error('Clipboard/capture image limit: 20 MiB');if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error('PNG image required');ext='png';}
   else if(mode==='screenshot'){if(!url||!this.screenshot)throw new Error('Web capture provider unavailable');const result=await this.screenshot(url);bytes=result.png;title=title||String(result.title||'').slice(0,255);ext='png';}
   else{
     if(!url)throw new Error('주소가 필요합니다.');const response=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)});if(!response.ok)throw new Error('Download HTTP '+response.status);checkedURL(response.url);
     if(Number(response.headers.get('content-length'))>50*1024*1024)throw new Error('Download limit: 50 MiB');const reader=response.body.getReader(),chunks=[];let size=0;
     try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>50*1024*1024)throw new Error('Download limit: 50 MiB');chunks.push(Buffer.from(part.value));}}finally{await reader.cancel().catch(()=>{});}
     bytes=Buffer.concat(chunks);ext=path.extname(new URL(response.url).pathname).slice(1).toLowerCase();
     if(!/^[a-z0-9]{1,16}$/.test(ext))ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'})[response.headers.get('content-type')?.split(';')[0]]||'bin';
     if(!title)title=decodeURIComponent(path.basename(new URL(response.url).pathname)).slice(0,255)||new URL(url).hostname;
   }
   if(bytes.length>50*1024*1024)throw new Error('Capture limit: 50 MiB');
   signal?.throwIfAborted();if(target!==this.getLibrary())throw new Error('수집 중 라이브러리가 변경됐습니다.');
   const file=path.join(this.root,crypto.randomUUID()+'.'+ext);fs.writeFileSync(file,bytes,{flag:'wx'});
   try{const library=target,result=await (this.importer?this.importer(library,[file],{folderId,tags}):library.importFiles([file],{folderId,tags}));library.refresh?.();if(result.added.length){const item=result.added[0];library.updateItems([item.id],{name:title.trim()||'수집한 자료',url:mode==='bookmark'?url:sourcePageUrl||url,notes:[mode==='bookmark'?'웹 북마크':mode==='screenshot'?'웹 페이지 캡처':'',sourcePageUrl?'페이지 출처: '+sourcePageUrl:'',sourceImageUrl?'이미지 출처: '+sourceImageUrl:''].filter(Boolean).join('\n')});}return result;}
   finally{this.guard();if(fs.existsSync(file))fs.unlinkSync(file);}
 }
}
function distance(a,b){let bits=BigInt('0x'+a)^BigInt('0x'+b),count=0;while(bits){bits&=bits-1n;count++;}return count;}
function rgb(hex){return [1,3,5].map(index=>parseInt(hex.slice(index,index+2),16));}
function similarImages(items,{maxDistance=6,colorDistance=90,aspectTolerance=.2}={}){
 if(!Number.isInteger(maxDistance)||maxDistance<0||maxDistance>16||!Number.isFinite(colorDistance)||colorDistance<0||colorDistance>442||!Number.isFinite(aspectTolerance)||aspectTolerance<0||aspectTolerance>1)throw new Error('Invalid similarity settings');
 const known=items.filter(x=>!x.trashedAt&&/^[a-f0-9]{16}$/.test(x.perceptualHash||'')&&x.width>0&&x.height>0),groups=[],buckets=new Map();let tree;
 function insert(hash){if(!tree){tree={hash,children:new Map()};return;}let node=tree;while(true){const d=distance(hash,node.hash);if(d===0)return;if(!node.children.has(d)){node.children.set(d,{hash,children:new Map()});return;}node=node.children.get(d);}}
 function neighbors(hash){const found=[],pending=tree?[tree]:[];while(pending.length){const node=pending.pop(),d=distance(hash,node.hash);if(d<=maxDistance)found.push(node.hash);for(const [edge,child]of node.children)if(edge>=d-maxDistance&&edge<=d+maxDistance)pending.push(child);}return found;}
 for(const item of known){const ratio=item.width/item.height;let group;
   for(const hash of neighbors(item.perceptualHash)){const candidates=buckets.get(hash);
     group=candidates.find(g=>Math.abs(ratio/g.ratio-1)<=aspectTolerance&&(!item.dominantColor||!g.first.dominantColor||Math.hypot(...rgb(item.dominantColor).map((v,i)=>v-rgb(g.first.dominantColor)[i]))<=colorDistance));if(group)break;
   }
   if(group)group.items.push(item);else{group={first:item,ratio,items:[item]};groups.push(group);const bucket=buckets.get(item.perceptualHash)||[];bucket.push(group);buckets.set(item.perceptualHash,bucket);insert(item.perceptualHash);}
 }
 return {analyzed:known.length,unprocessed:items.filter(x=>isImageItem(x)&&!x.trashedAt&&!x.perceptualHash).length,groups:groups.filter(g=>g.items.length>1).map(g=>({items:g.items,referenceId:g.first.id}))};
}
module.exports={CaptureService,checkedURL,similarImages,distance};
