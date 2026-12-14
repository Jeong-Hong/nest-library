'use strict';
importScripts('shared.js');
const Core=NestExtension,client=Core.createClient(chrome,fetch),PREPS='nestPreparations';
let preps=[],lastCapture=0,captureLock=Promise.resolve();
const ready=(async()=>{await client.restrictStorage();preps=(await chrome.storage.local.get(PREPS))[PREPS]||[];for(const job of preps)if(job.state==='preparing'){job.state='failed';job.error='브라우저 수집이 중단됐습니다. 해당 페이지에서 다시 시도하세요.';}await persist();})();
async function persist(){preps=preps.slice(-30);await chrome.storage.local.set({[PREPS]:preps});}
async function remember(result,tabId){await chrome.storage.local.set({[Core.RESULT_KEY]:{...result,at:new Date().toISOString()}});if(Number.isInteger(tabId)&&tabId>=0){await chrome.action.setBadgeBackgroundColor({tabId,color:result.ok?'#168269':'#b9424b'});await chrome.action.setBadgeText({tabId,text:result.ok?'OK':'!'});}}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function checkedTab(tabId,url){const tab=await chrome.tabs.get(tabId),[active]=await chrome.tabs.query({active:true,windowId:tab.windowId});if(!tab.active||active?.id!==tabId||url&&tab.url!==url)throw new Error('탭이나 페이지가 바뀌었습니다. 원래 페이지에서 다시 수집하세요.');Core.checkedURL(tab.url);return tab;}
async function tools(tabId,method,args=[]){
 await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['page-tools.js']});
 const values=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:async(method,args)=>{
  try{return {ok:true,value:await window.__nestCollector[method](...args)};}
  catch(error){return {ok:false,error:String(error?.message||'페이지 이미지 처리에 실패했습니다.').slice(0,300)};}
 },args:[method,args]});
 const result=values.find(value=>value.frameId===0)?.result;
 if(!result||typeof result.ok!=='boolean')throw new Error('페이지 처리 결과를 받지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하세요.');
 if(!result.ok)throw new Error(Core.safeMessage(result.error));
 return result.value;
}
async function capturePNG(tabId,url){const previous=captureLock;let release;captureLock=new Promise(r=>release=r);await previous;try{const tab=await checkedTab(tabId,url);await delay(Math.max(0,600-(Date.now()-lastCapture)));lastCapture=Date.now();const png=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'});await checkedTab(tabId,url);return Core.checkedPNG(png);}finally{release();}}
async function pngData(canvas){const blob=await canvas.convertToBlob({type:'image/png'});if(blob.size>20*1024*1024)throw new Error('캡처 PNG가 20 MiB를 초과합니다. 영역 캡처로 나눠 저장하세요.');const bytes=new Uint8Array(await blob.arrayBuffer());let value='';for(let i=0;i<bytes.length;i+=32768)value+=String.fromCharCode(...bytes.subarray(i,i+32768));return Core.checkedPNG('data:image/png;base64,'+btoa(value));}
async function bitmap(png){const raw=atob(png.slice(png.indexOf(',')+1)),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return createImageBitmap(new Blob([bytes],{type:'image/png'}));}
async function enqueue(input,requestId){const result=await client.enqueue({...input,requestId});return {status:'queued',id:result.id,message:'저장 대기열에 추가했습니다.'};}
async function fullPage(job){let info,canvas,scale,height,y=0,steps=0;try{
 info=await tools(job.tabId,'prepare',[job.id]);const image=await bitmap(await capturePNG(job.tabId,job.url));scale=image.width/info.viewportWidth;height=Math.min(info.height,12000);const width=Math.round(info.width*scale),pixels=Math.ceil(height*scale);if(width*pixels>20e6){image.close();throw new Error('전체 캡처가 20 MP를 초과합니다. 영역 캡처로 나눠 저장하세요.');}canvas=new OffscreenCanvas(width,pixels);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,pixels);ctx.drawImage(image,0,0);image.close();
 while(y+info.viewportHeight<height){if(job.state==='cancelled')throw new Error('수집 취소됨');if(++steps>30)throw new Error('전체 캡처는 30개 화면까지 지원합니다.');const next=await tools(job.tabId,'scroll',[job.id,Math.min(y+info.viewportHeight,height-info.viewportHeight),true]);await checkedTab(job.tabId,job.url);if(next.y<=y)throw new Error('페이지 스크롤이 진행되지 않습니다.');y=next.y;const tile=await bitmap(await capturePNG(job.tabId,job.url));try{if(tile.width!==Math.round(info.viewportWidth*scale))throw new Error('캡처 중 화면 크기나 확대 비율이 바뀌었습니다.');ctx.drawImage(tile,0,Math.round(y*scale));}finally{tile.close();}job.done=Math.min(height,Math.round(y+info.viewportHeight));job.total=height;await persist();}
 if(job.state==='cancelled')throw new Error('수집 취소됨');const title=job.title+(info.height>12000?' (앞부분 12,000px)':'');const result=await enqueue({mode:'image',url:job.url,title,imageData:await pngData(canvas),tags:job.tags,folderId:job.folderId,sourcePageUrl:job.url},job.id);job.serverId=result.id;job.state='queued';if(info.height>12000)job.warning='12,000px를 넘는 페이지는 앞부분만 저장했습니다.';
 }finally{if(info)await tools(job.tabId,'restore',[job.id]).catch(()=>{});}}
async function runPreparation(job){
 try{
  await checkedTab(job.tabId,job.url);
  if(job.mode==='full')await fullPage(job);
  else if(job.mode==='region'){job.state='selecting';await persist();await tools(job.tabId,'pickRegion',[job.id]);}
  else {
   const video=job.mode==='videos',candidates=await tools(job.tabId,video?'discoverVideos':'discover');
   if(job.state==='cancelled')return;
   if(!candidates.length)throw new Error(video?'직접 다운로드할 영상 파일을 찾지 못했습니다. 분할 스트리밍이나 blob: 영상은 지원하지 않습니다.':'이 페이지에서 수집할 이미지를 찾지 못했습니다.');
   await checkedTab(job.tabId,job.url);
   job.candidates=video?candidates.map(({id,url,title})=>({id,url,title})):candidates;
   job.state='selecting';
   await persist();
   if(job.state==='selecting')await tools(job.tabId,video?'pickVideos':'pickImages',[job.id,candidates]);
  }
  await persist();
 }catch(error){if(job.state!=='cancelled'){job.state='failed';job.error=Core.safeMessage(error.message);}await persist();await remember({ok:false,message:job.error||'수집 취소됨'},job.tabId).catch(()=>{});}
}
async function popupCapture(message){await ready;const tab=await checkedTab(message.tabId);const input={url:tab.url,title:tab.title||new URL(tab.url).hostname,tags:Core.checkedTags(message.tags||[]),folderId:Core.checkedFolder(message.folderId)};
 if(message.mode==='bookmark')return enqueue({...input,mode:'bookmark'},crypto.randomUUID());
 if(message.mode==='visible')return enqueue({...input,mode:'image',imageData:await capturePNG(tab.id,tab.url),sourcePageUrl:tab.url},crypto.randomUUID());
 if(message.mode==='screenshot')return enqueue({...input,mode:'screenshot'},crypto.randomUUID());
 if(!['full','region','images','videos'].includes(message.mode))throw new Error('지원하지 않는 수집 방식입니다.');
 if(message.mode==='videos')await client.requireVideoCapture();
 if(preps.some(j=>j.tabId===tab.id&&['preparing','selecting'].includes(j.state)))throw new Error('이 탭에서 수집이 진행 중입니다. 대기열에서 취소한 뒤 다시 시도하세요.');
 const job={id:crypto.randomUUID(),tabId:tab.id,...input,mode:message.mode,state:'preparing',created:new Date().toISOString(),done:0,total:0};preps.push(job);await persist();runPreparation(job);return {id:job.id,status:'preparing',message:message.mode==='full'?'현재 탭을 캡처하고 있습니다.':'웹 페이지에서 저장할 대상을 선택하세요.'};
}
async function selected(message,sender){await ready;const job=preps.find(j=>j.id===message.jobId);if(!job||job.state!=='selecting'||sender.tab?.id!==job.tabId||sender.frameId!==0||sender.url!==job.url)throw new Error('Invalid page selection');await checkedTab(job.tabId,job.url);
 const expected={region:'region-picked',images:'images-picked',videos:'videos-picked'}[job.mode];
 if(job.state!=='selecting'||![expected,'selection-cancelled'].includes(message.action))throw new Error('Invalid page selection');
 if(message.action==='selection-cancelled'){job.state='cancelled';await persist();return {ok:true};}job.state='preparing';await persist();try{
 if(message.action==='region-picked'){const r=message.rect;if(!r||![r.x,r.y,r.width,r.height,r.viewportWidth,r.viewportHeight].every(Number.isFinite)||r.x<0||r.y<0||r.width<4||r.height<4||r.x+r.width>r.viewportWidth+1||r.y+r.height>r.viewportHeight+1)throw new Error('Invalid selected area');await delay(120);const image=await bitmap(await capturePNG(job.tabId,job.url));try{const sx=image.width/r.viewportWidth,sy=image.height/r.viewportHeight,canvas=new OffscreenCanvas(Math.round(r.width*sx),Math.round(r.height*sy));canvas.getContext('2d').drawImage(image,Math.round(r.x*sx),Math.round(r.y*sy),canvas.width,canvas.height,0,0,canvas.width,canvas.height);if(job.state==='cancelled')throw new Error('수집 취소됨');const result=await enqueue({mode:'image',url:job.url,title:job.title+' (영역)',imageData:await pngData(canvas),tags:job.tags,folderId:job.folderId,sourcePageUrl:job.url},job.id);job.serverId=result.id;}finally{image.close();}job.state='queued';}
 else if(message.action==='images-picked'){if(!Array.isArray(message.ids)||!message.ids.length||message.ids.length>200||new Set(message.ids).size!==message.ids.length||message.ids.some(id=>!job.candidates.some(c=>c.id===id)))throw new Error('Invalid image selection');job.total=message.ids.length;job.done=0;job.errors=[];for(const id of message.ids){if(job.state==='cancelled')break;await checkedTab(job.tabId,job.url);const item=job.candidates.find(c=>c.id===id);try{let input;try{input={mode:'image',url:job.url,imageData:Core.checkedPNG(await tools(job.tabId,'readCandidate',[id]))};}catch(error){if(!item.url||!/^https?:/.test(item.url))throw error;input={mode:'download',url:Core.checkedURL(item.url)};}await enqueue({...input,title:item.title||job.title+' 이미지',tags:job.tags,folderId:job.folderId,sourcePageUrl:job.url,...(/^https?:/.test(item.url||'')?{sourceImageUrl:item.url}:{})},job.id+'_'+id);}catch(error){job.errors.push(Core.safeMessage(error.message));}job.done++;await persist();}if(job.state!=='cancelled'){job.state=job.errors.length?'failed':'queued';job.error=job.errors.length?job.errors.slice(0,3).join(' · '):null;}}
 else if(message.action==='videos-picked'){
  const candidates=new Map(job.candidates.map(item=>[item.id,item]));
  const ids=message.ids;
  if(!Array.isArray(ids)||!ids.length||ids.length>200||new Set(ids).size!==ids.length||ids.some(id=>!candidates.has(id)))throw new Error('잘못된 영상 선택입니다.');
  job.total=ids.length;job.done=0;
  const errors=[];
  for(const id of ids){
   if(job.state==='cancelled')break;
   const item=candidates.get(id);
   try{
    await enqueue({mode:'video',url:item.url,title:item.title||job.title+' 영상',tags:job.tags,folderId:job.folderId,sourcePageUrl:job.url},job.id+'_'+id);
   }catch(error){errors.push(Core.safeMessage(error.message));}
   job.done++;
   await persist();
  }
  if(job.state!=='cancelled'){
   job.state=errors.length?'failed':'queued';
   job.error=errors.length?errors.slice(0,3).join(' · '):null;
  }
 }
 await persist();return {ok:true};
 }catch(error){if(job.state!=='cancelled'){job.state='failed';job.error=Core.safeMessage(error.message);}await persist();return {ok:false,message:job.error||'수집 취소됨'};}}
async function status(){await ready;const remote=await client.jobs();return {...remote,preparations:preps.map(({candidates,...job})=>job).reverse()};}
async function action(message){await ready;if(message.kind==='server')return client.jobAction(message.id,message.operation);const job=preps.find(j=>j.id===message.id);if(!job)throw new Error('Unknown preparation');if(message.operation==='cancel'){job.state='cancelled';await tools(job.tabId,'removeOverlay').catch(()=>{});await persist();return {ok:true};}if(message.operation==='retry'){if(job.state!=='failed')throw new Error('실패한 수집만 다시 시도할 수 있습니다.');const result=await popupCapture({...job,tabId:job.tabId});job.state='cancelled';await persist();return result;}throw new Error('Invalid action');}
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{if(sender.id!==chrome.runtime.id)return false;const fromPopup=sender.url===chrome.runtime.getURL('popup.html');let work;if(fromPopup&&message?.action==='collect')work=popupCapture(message);else if(fromPopup&&message?.action==='queue-status')work=status();else if(fromPopup&&message?.action==='queue-action')work=action(message);else if(!fromPopup&&['region-picked','images-picked','videos-picked','selection-cancelled'].includes(message?.action))work=selected(message,sender);else return false;work.then(async result=>{if(message.action==='collect')await remember({ok:true,...result},message.tabId).catch(()=>{});sendResponse({ok:true,...result});}).catch(async error=>{const response={ok:false,status:'error',message:Core.safeMessage(error.message)};if(message.action==='collect')await remember(response,message.tabId).catch(()=>{});sendResponse(response);});return true;});
function addMenu(properties){return new Promise((resolve,reject)=>chrome.contextMenus.create(properties,()=>chrome.runtime.lastError?reject(new Error('수집 메뉴를 만들지 못했습니다.')):resolve()));}
chrome.runtime.onInstalled.addListener(()=>{chrome.contextMenus.removeAll().then(async()=>{const documentUrlPatterns=['http://*/*','https://*/*'];await addMenu({id:'nest-image',title:'Nest Library에 이미지 저장',contexts:['image'],documentUrlPatterns,targetUrlPatterns:documentUrlPatterns});await addMenu({id:'nest-link',title:'Nest Library에 링크 북마크',contexts:['link'],documentUrlPatterns,targetUrlPatterns:documentUrlPatterns});await addMenu({id:'nest-video',title:'Nest Library에 영상 저장',contexts:['video'],documentUrlPatterns,targetUrlPatterns:documentUrlPatterns});}).catch(()=>{});});
async function contextCapture(info,tab){await ready;const defaults=(await chrome.storage.local.get(Core.DEFAULTS_KEY))[Core.DEFAULTS_KEY]||{},url=Core.checkedURL(info.menuItemId==='nest-image'?info.srcUrl:info.linkUrl),pageURL=Core.checkedURL(info.pageUrl||tab.url);let input;if(info.menuItemId==='nest-image'){try{input={mode:'image',url:pageURL,imageData:Core.checkedPNG(await tools(tab.id,'readImage',[url]))};}catch{input={mode:'download',url};}}else input={mode:'bookmark',url};const result=await enqueue({...input,title:info.menuItemId==='nest-image'?'':info.linkText||new URL(url).hostname,tags:Core.checkedTags(defaults.tags||[]),folderId:Core.checkedFolder(defaults.folderId),sourcePageUrl:pageURL,...(info.menuItemId==='nest-image'?{sourceImageUrl:url}:{})},crypto.randomUUID());await remember({ok:true,...result},tab.id).catch(()=>{});return result;}
async function contextVideo(info,tab){
 await ready;
 const defaults=(await chrome.storage.local.get(Core.DEFAULTS_KEY))[Core.DEFAULTS_KEY]||{};
 const result=await enqueue({mode:'video',url:Core.checkedURL(info.srcUrl),sourcePageUrl:Core.checkedURL(info.pageUrl||tab.url),tags:Core.checkedTags(defaults.tags||[]),folderId:Core.checkedFolder(defaults.folderId)},crypto.randomUUID());
 await remember({ok:true,...result},tab.id).catch(()=>{});
}
chrome.contextMenus.onClicked.addListener((info,tab)=>{
 if(!['nest-image','nest-link','nest-video'].includes(info.menuItemId))return;
 const work=info.menuItemId==='nest-video'?contextVideo(info,tab):contextCapture(info,tab);
 work.catch(error=>remember({ok:false,status:'error',message:Core.safeMessage(error.message)},tab?.id).catch(()=>{}));
});
