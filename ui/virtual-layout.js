'use strict';
(function(scope){
 function positions(items,{width,cardSize=180,layout='grid',gap=16}){
  width=Math.max(1,width);const columns=layout==='list'?1:Math.max(1,Math.floor((width+gap)/(cardSize+gap))),columnWidth=(width-(columns-1)*gap)/columns,heights=Array(columns).fill(0),result=[];
  items.forEach((item,index)=>{let column=layout==='waterfall'?heights.indexOf(Math.min(...heights)):index%columns;
   const height=layout==='list'?66:layout==='waterfall'?Math.max(100,Math.min(440,columnWidth/(item.width&&item.height?item.width/item.height:1.3)))+84:cardSize*.78+84;
   const y=layout==='waterfall'?heights[column]:Math.floor(index/columns)*(height+gap);result.push({id:item.id,index,x:column*(columnWidth+gap),y,width:columnWidth,height});heights[column]=y+height+gap;
  });return {positions:result,height:Math.max(0,...heights)-gap,columns};
 }
 function visible(layout,top,height,overscan=250){return layout.positions.filter(p=>p.y+p.height>=top-overscan&&p.y<=top+height+overscan);}
 const api=Object.freeze({positions,visible});if(typeof module==='object')module.exports=api;else scope.nestVirtual=api;
})(typeof window==='object'?window:globalThis);
