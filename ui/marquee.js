'use strict';
(function(scope){
 const rect=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)});
 const intersects=(a,b)=>a.width>0&&a.height>0&&a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 function selection(original,hits,mode){const out=mode==='replace'?new Set():new Set(original);for(const id of hits){if(mode==='toggle'&&out.has(id))out.delete(id);else out.add(id);}return out;}
 function attach(area,{grid,getRects,getSelection,setSelection,context=()=>0,blocked=()=>false,onComplete=()=>{}}){
  let drag=null,frame=0,scrollTimer=0,suppressUntil=0;const box=document.createElement('div');box.className='selection-marquee';box.hidden=true;document.body.append(box);
  const point=(x,y)=>{const g=grid.getBoundingClientRect(),a=area.getBoundingClientRect();return {x:Math.max(a.left,Math.min(a.right,x))-g.left,y:Math.max(a.top,Math.min(a.bottom,y))-g.top};};
  function stop(cancel=false){if(!drag)return;const old=drag;drag=null;if(frame)cancelAnimationFrame(frame);frame=0;clearTimeout(scrollTimer);scrollTimer=0;box.hidden=true;area.classList.remove('marquee-selecting');if(area.hasPointerCapture(old.pointerId))area.releasePointerCapture(old.pointerId);if(old.started){suppressUntil=performance.now()+250;if(cancel&&old.context===context())setSelection(new Set(old.original),false);else if(!cancel)onComplete();}}
  function paint(){if(frame)cancelAnimationFrame(frame);frame=0;clearTimeout(scrollTimer);scrollTimer=0;if(!drag||!drag.started)return;if(drag.context!==context()||blocked()){stop(true);return;}const bounds=area.getBoundingClientRect(),edge=28;let speed=0;if(drag.y<bounds.top+edge)speed=-Math.min(20,(bounds.top+edge-drag.y)*.8);else if(drag.y>bounds.bottom-edge)speed=Math.min(20,(drag.y-(bounds.bottom-edge))*.8);if(speed)area.scrollTop+=speed;
   const region=rect(drag.start,point(drag.x,drag.y)),hits=getRects().filter(r=>intersects(region,r)).map(r=>r.id),key=hits.join(',');if(key!==drag.lastHits){drag.lastHits=key;setSelection(selection(drag.original,hits,drag.mode),true);}
   const g=grid.getBoundingClientRect(),left=Math.max(bounds.left,region.x+g.left),top=Math.max(bounds.top,region.y+g.top),right=Math.min(bounds.right,region.x+g.left+region.width),bottom=Math.min(bounds.bottom,region.y+g.top+region.height);Object.assign(box.style,{left:left+'px',top:top+'px',width:Math.max(0,right-left)+'px',height:Math.max(0,bottom-top)+'px'});
   if(speed&&drag)scrollTimer=setTimeout(paint,16);
  }
  area.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary||blocked()||e.target.closest('button,input,select,textarea,a,[contenteditable]'))return;if(e.target!==area&&!grid.contains(e.target))return;drag={pointerId:e.pointerId,x:e.clientX,y:e.clientY,originX:e.clientX,originY:e.clientY,start:point(e.clientX,e.clientY),original:new Set(getSelection()),mode:e.ctrlKey||e.metaKey?'toggle':e.shiftKey?'add':'replace',context:context(),started:false};});
  area.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.pointerId)return;drag.x=e.clientX;drag.y=e.clientY;if(!drag.started&&Math.hypot(e.clientX-drag.originX,e.clientY-drag.originY)>=6){drag.started=true;area.setPointerCapture(e.pointerId);box.hidden=false;area.classList.add('marquee-selecting');}if(drag.started){e.preventDefault();if(!frame)frame=requestAnimationFrame(paint);}});
  area.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.pointerId)return;if(drag.started){drag.x=e.clientX;drag.y=e.clientY;paint();e.preventDefault();}stop();});
  area.addEventListener('pointercancel',()=>stop(true));area.addEventListener('lostpointercapture',()=>stop(true));window.addEventListener('blur',()=>stop(true));window.addEventListener('pointerup',e=>{if(drag&&!drag.started&&drag.pointerId===e.pointerId)stop();},true);
  area.addEventListener('click',e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag?.started){e.preventDefault();e.stopImmediatePropagation();stop(true);}},true);
  return {cancel:()=>stop(true),active:()=>!!drag?.started};
 }
 const api=Object.freeze({rect,intersects,selection,attach});if(typeof module==='object')module.exports=api;else scope.nestMarquee=api;
})(typeof window==='object'?window:globalThis);
