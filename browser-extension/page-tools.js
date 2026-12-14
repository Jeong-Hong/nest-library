(function(){
 'use strict';if(window.__nestCollector)return;
 let capture=null,overlay=null,candidateMap=new Map();
 const cleanURL=value=>{try{const u=new URL(value,location.href);return ['http:','https:','blob:','data:'].includes(u.protocol)?u.href:null;}catch{return null;}};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const metrics=()=>({width:document.documentElement.clientWidth,viewportWidth:innerWidth,viewportHeight:innerHeight,height:Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0),x:scrollX,y:scrollY,scale:devicePixelRatio,url:location.href});
 async function settled(){await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await Promise.race([Promise.all(Array.from(document.images).filter(i=>{const r=i.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;}).map(i=>i.decode?.().catch(()=>{}))),wait(450)]);await wait(150);return metrics();}
 function removeOverlay(){if(!overlay)return;overlay.host.remove();document.removeEventListener('keydown',overlay.key,true);overlay=null;}
 function restore(id){if(!capture||capture.id!==id)return;for(const old of capture.hidden)old.element.style.setProperty('visibility',old.value,old.priority);document.documentElement.style.setProperty('scroll-behavior',capture.behavior,capture.priority);scrollTo(capture.x,capture.y);capture=null;}
 async function prepare(id){if(capture)throw new Error('이 페이지에서 다른 캡처가 진행 중입니다.');capture={id,x:scrollX,y:scrollY,behavior:document.documentElement.style.getPropertyValue('scroll-behavior'),priority:document.documentElement.style.getPropertyPriority('scroll-behavior'),hidden:[]};document.documentElement.style.setProperty('scroll-behavior','auto','important');scrollTo(0,0);return settled();}
 async function scroll(id,y,hideFixed){if(!capture||capture.id!==id)throw new Error('캡처 세션이 바뀌었습니다.');if(hideFixed){for(const element of Array.from(document.querySelectorAll('body *')).slice(0,4000)){if(capture.hidden.some(old=>old.element===element))continue;const style=getComputedStyle(element);if(['fixed','sticky'].includes(style.position)){capture.hidden.push({element,value:element.style.getPropertyValue('visibility'),priority:element.style.getPropertyPriority('visibility')});element.style.setProperty('visibility','hidden','important');}}}scrollTo(0,y);return settled();}
 function shell(jobId){removeOverlay();const host=document.createElement('div');host.setAttribute('data-nest-collector','');Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'2147483647'});const shadow=host.attachShadow({mode:'open'}),style=document.createElement('style');style.textContent='*{box-sizing:border-box}button,input{font:14px Segoe UI,sans-serif}button{background:#9de0c8;color:#123329;border:0;border-radius:6px;padding:10px 16px;cursor:pointer}.bar{position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#192329;color:#fff;padding:12px 18px;border-radius:10px;font:14px Segoe UI,sans-serif;display:flex;gap:16px;align-items:center;box-shadow:0 3px 20px #0008}.veil{position:absolute;inset:0;background:#0003;cursor:crosshair;touch-action:none}.box{position:fixed;border:2px solid #9de0c8;background:#9de0c826;pointer-events:none}.gallery{position:absolute;inset:70px 25px 25px;overflow:auto;background:#192329;padding:18px;border-radius:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.card{background:#25343c;color:white;border:1px solid #456;display:block;padding:10px;font:12px Segoe UI,sans-serif;overflow-wrap:anywhere}.card img{width:100%;height:120px;object-fit:contain}.card input{margin-right:8px}';shadow.append(style);document.documentElement.append(host);
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();removeOverlay();chrome.runtime.sendMessage({action:'selection-cancelled',jobId}).catch(()=>{});}};document.addEventListener('keydown',key,true);overlay={host,shadow,key};return overlay;
 }
 function pickRegion(jobId){const ui=shell(jobId),veil=document.createElement('div'),bar=document.createElement('div'),cancel=document.createElement('button'),box=document.createElement('div');veil.className='veil';bar.className='bar';bar.textContent='저장할 영역을 드래그하세요 · Esc 취소';cancel.textContent='취소';cancel.onclick=()=>{removeOverlay();chrome.runtime.sendMessage({action:'selection-cancelled',jobId}).catch(()=>{});};bar.append(cancel);box.className='box';box.hidden=true;ui.shadow.append(veil,box,bar);let start;
  veil.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();start={x:e.clientX,y:e.clientY};veil.setPointerCapture(e.pointerId);box.hidden=false;});
  veil.addEventListener('pointermove',e=>{if(!start)return;Object.assign(box.style,{left:Math.min(start.x,e.clientX)+'px',top:Math.min(start.y,e.clientY)+'px',width:Math.abs(start.x-e.clientX)+'px',height:Math.abs(start.y-e.clientY)+'px'});});
  veil.addEventListener('pointerup',e=>{if(!start)return;const rect={x:Math.max(0,Math.min(start.x,e.clientX)),y:Math.max(0,Math.min(start.y,e.clientY)),width:Math.abs(start.x-e.clientX),height:Math.abs(start.y-e.clientY),viewportWidth:innerWidth,viewportHeight:innerHeight};if(rect.width<4||rect.height<4){start=null;box.hidden=true;return;}removeOverlay();chrome.runtime.sendMessage({action:'region-picked',jobId,rect}).catch(()=>{});});
  return {started:true};
 }
 function discover(){const found=new Map();function add(raw,title,element){const url=cleanURL(raw);if(!url||found.has(url)||found.size>=200)return;found.set(url,{id:String(found.size),url,title:String(title||'').slice(0,255),width:element?.naturalWidth||Math.round(element?.getBoundingClientRect().width||0),height:element?.naturalHeight||Math.round(element?.getBoundingClientRect().height||0)});}
  for(const image of document.images){const link=image.closest('a')?.href;add(link&&/\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(link)?link:image.currentSrc||image.src,image.alt,image);}
  for(const element of Array.from(document.querySelectorAll('body *')).slice(0,2000)){const value=getComputedStyle(element).backgroundImage;for(const match of value.matchAll(/url\(["']?([^"')]+)["']?\)/g))add(match[1],element.getAttribute('aria-label')||'',element);}
  candidateMap=new Map([...found.values()].map(item=>[item.id,item]));return [...found.values()].map(item=>({...item,url:item.url.startsWith('data:')?null:item.url}));
 }
 function discoverVideos() {
  const found=new Map(),videoFile=/\.(mp4|m4v|webm|mov|mkv|avi)$/i;
  function add(raw, {title,poster,width,height,link=false}={}) {
   if (!raw || found.size>=200) return;
   const url=cleanURL(raw);
   if (!url || !/^https?:/.test(url) || url.length>8192 || found.has(url)) return;
   const parsed=new URL(url);
   if (parsed.username || parsed.password || /\.(m3u8?|mpd)$/i.test(parsed.pathname) || (link && !videoFile.test(parsed.pathname))) return;
   let filename=parsed.pathname.split('/').pop();
   try { filename=decodeURIComponent(filename); } catch {}
   found.set(url,{id:String(found.size),url,title:String(title||filename||'영상').trim().slice(0,255),poster:poster||null,width,height,host:parsed.host});
  }
  const xHost=/^(?:www\.)?(?:x\.com|twitter\.com)$|^mobile\.twitter\.com$/i;
  const xPost=/^\/(?:[a-z0-9_]+|i\/web)\/status\/\d{1,20}(?:\/video\/[1-4])?\/?$/i;
  if (xHost.test(location.hostname) && xPost.test(location.pathname)) add(location.href,{title:'현재 X 게시물의 영상'});
  for (const video of document.querySelectorAll('video')) {
   const details={title:video.getAttribute('aria-label')||video.title,poster:/^https?:/.test(video.poster)&&video.poster.length<=8192?video.poster:null,width:video.videoWidth,height:video.videoHeight};
   add(video.currentSrc,details);
   add(video.getAttribute('src'),details);
   for (const source of video.querySelectorAll('source[src]')) {
    if (!/mpegurl|dash\+xml/i.test(source.type)) add(source.getAttribute('src'),details);
   }
  }
  for (const link of document.querySelectorAll('a[href]')) add(link.getAttribute('href'),{title:(link.textContent||'').trim()||link.title,link:true});
  return [...found.values()];
 }
 function pickMedia(jobId,candidates,isVideo=false){
  const type=isVideo?'영상':'이미지',ui=shell(jobId),bar=document.createElement('div'),gallery=document.createElement('div'),save=document.createElement('button'),cancel=document.createElement('button');bar.className='bar';bar.textContent='저장할 '+type+' 선택 · 최대 200개';gallery.className='gallery';save.textContent='선택 '+type+' 저장';cancel.textContent='취소';const choices=[];
  for(const item of candidates){
   const label=document.createElement('label'),check=document.createElement('input'),text=document.createElement('span');
   label.className='card';check.type='checkbox';check.value=item.id;
   const preview=isVideo?item.poster:candidateMap.get(item.id)?.url||item.url;
   if(preview){const image=document.createElement('img');image.src=preview;image.alt='';label.append(image);}
   text.textContent=(item.title||type)+(item.width&&item.height?' · '+item.width+'×'+item.height:'')+(isVideo?' · '+item.host:'');
   label.append(check,text);gallery.append(label);choices.push(check);
  }
  save.onclick=()=>{const ids=choices.filter(c=>c.checked).map(c=>c.value);if(!ids.length)return;removeOverlay();chrome.runtime.sendMessage({action:isVideo?'videos-picked':'images-picked',jobId,ids}).catch(()=>{});};cancel.onclick=()=>{removeOverlay();chrome.runtime.sendMessage({action:'selection-cancelled',jobId}).catch(()=>{});};bar.append(save,cancel);ui.shadow.append(gallery,bar);return {started:true};
 }
 async function readImage(url){url=cleanURL(url);if(!url)throw new Error('Invalid image source');const response=await fetch(url,{credentials:'same-origin',signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error('Image HTTP '+response.status);const blob=await response.blob();if(blob.size>20*1024*1024)throw new Error('Browser image limit: 20 MiB');const image=await createImageBitmap(blob);try{if(image.width*image.height>20e6)throw new Error('Browser image limit: 20 MP');const canvas=new OffscreenCanvas(image.width,image.height);canvas.getContext('2d').drawImage(image,0,0);const png=await canvas.convertToBlob({type:'image/png'});if(png.size>20*1024*1024)throw new Error('PNG limit: 20 MiB');return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Image read failed'));reader.readAsDataURL(png);});}finally{image.close();}}
 window.__nestCollector={metrics,prepare,scroll,restore,pickRegion,discover,discoverVideos,pickImages:(...args)=>pickMedia(...args),pickVideos:(jobId,candidates)=>pickMedia(jobId,candidates,true),readImage,readCandidate:id=>{const item=candidateMap.get(id);if(!item)throw new Error('이미지 목록이 바뀌었습니다. 다시 선택하세요.');return readImage(item.url);},removeOverlay};
})();
