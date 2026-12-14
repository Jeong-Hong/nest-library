'use strict';

const icons = {
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  'rotate-left':'<path d="M3 9a9 9 0 1 1 1 8M3 3v6h6"/>',
  'rotate-right':'<path d="M21 9a9 9 0 1 0-1 8M21 3v6h-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  all:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  waterfall:'<rect x="3" y="3" width="7" height="11" rx="1"/><rect x="14" y="3" width="7" height="6" rx="1"/><rect x="3" y="18" width="7" height="3" rx="1"/><rect x="14" y="13" width="7" height="8" rx="1"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12"/><path d="M3 5h1M3 12h1M3 19h1"/>',
  recent:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9H3Z"/>',
  'folder-empty':'<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9H3Z"/><path d="M9 14h6"/>',
  tag:'<path d="m12 3 9 9-9 9-9-9V3Z"/><circle cx="7.5" cy="7.5" r=".9"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
  smart:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  filter:'<path d="M3 5h18M6 12h12M9 19h6"/><circle cx="8" cy="5" r="2"/><circle cx="16" cy="12" r="2"/>',
  sort:'<path d="M8 3v18m-4-4 4 4 4-4M15 4h6M15 10h4M15 16h2"/>',
  panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  video:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 9 5 3-5 3Z"/>',
  audio:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  document:'<path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v5h4M9 12h6M9 16h6"/>',
  font:'<path d="m3 20 7-17 7 17M6 14h8M17 8h4M19 8v12M16 20h6"/>',
  model:'<path d="m12 3 9 5v9l-9 5-9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v9M7.5 5.5l9 5"/>',
  other:'<path d="M6 3h8l4 4v14H6Z"/><path d="M14 3v5h4"/>',
  layers:'<path d="m12 3 10 6-10 6L2 9Z"/><path d="m2 14 10 6 10-6M2 19l10 6 10-6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 10v7M12 7h.01"/>',
  settings:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  export:'<path d="M12 15V3m-4 4 4-4 4 4M4 14v7h16v-7"/>',
  import:'<path d="M12 3v12m-4-4 4 4 4-4M4 14v7h16v-7"/>',
  capture:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01M12 12v5m-2-2 2 2 2-2"/>',
  paste:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
  similar:'<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/><path d="m12 17 2-2 4 4M6 11l3-3 3 3"/>',
  link:'<path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 -1)"/>',
  undo:'<path d="M3 10h10a7 7 0 0 1 0 14M3 10l5-5M3 10l5 5" transform="translate(0 -3)"/>',
  redo:'<path d="M21 10H11a7 7 0 0 0 0 14M21 10l-5-5M21 10l-5 5" transform="translate(0 -3)"/>',
  annotation:'<path d="M4 3h16v13H9l-5 5Z"/><path d="M8 7h8M8 11h5"/>',
  plugin:'<path d="M4 4h6V2a3 3 0 0 1 6 0v2h4v6h2a3 3 0 0 1 0 6h-2v5h-6v-2a3 3 0 0 0-6 0v2H4Z"/>',
  external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',
  restore:'<path d="M3 10a9 9 0 1 1 1 8M3 4v6h6"/><path d="M12 7v5l3 2"/>',
  'chevron-down':'<path d="m6 9 6 6 6-6"/>',
  'chevron-up':'<path d="m6 15 6-6 6 6"/>',
  'chevron-left':'<path d="m15 6-6 6 6 6"/>',
  'chevron-right':'<path d="m9 6 6 6-6 6"/>',
};

const $ = id => document.getElementById(id);
const api = window.library;
let mediaInspectionBusy=false;
function emptyAdvanced(){return {addedAfter:'',addedBefore:'',modifiedAfter:'',modifiedBefore:'',minSize:'',maxSize:'',sizeUnit:'MB',minWidth:'',maxWidth:'',minHeight:'',maxHeight:'',minAspect:'',maxAspect:'',colorEnabled:false,color:'#9688c6',colorTolerance:'64',includeTags:'',excludeTags:'',tagsMatch:'all',includeFolders:[],excludeFolders:[],foldersMatch:'any'};}
const state = {
  snapshot:{items:[],folders:[],smartFolders:[],tagGroups:[],settings:{}}, items:[], selected:new Set(),
  section:'all', folderId:null, smartFolderId:null, tag:null, search:'', kind:'', ext:'', minRating:'',
  sort:'addedAt',order:'desc',layout:'grid',anchor:null,focusId:null,collapsed:new Set(),previewId:null,
  dirty:new Set(),rating:null,tagsMode:'add',folderMode:'add',generation:0,loading:false,advanced:emptyAdvanced(),pageStart:0,pageSize:200,total:0,totalBytes:0,anchorIndex:0,itemMap:new Map(),resultIndex:new Map(),theme:'dark',queryKey:'',
};
const sections = [
  {id:'all',label:'모든 파일',icon:'all'},
  {id:'recent',label:'최근 추가',icon:'recent'},
  {id:'starred',label:'별점 있는 파일',icon:'star'},
  {id:'unfiled',label:'분류되지 않은 파일',icon:'folder-empty'},
  {id:'untagged',label:'태그 없는 파일',icon:'tag'},
  {id:'trash',label:'휴지통',icon:'trash'},
];
const kindNames = {image:'이미지',video:'동영상',audio:'오디오',document:'문서',design:'디자인 파일',font:'폰트',model:'3D 모델',other:'기타'};

function icon(name){
  const span=document.createElement('span');span.className='icon';
  span.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.other)+'</svg>';
  return span;
}
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function button(text,iconName,className='quiet-button',handler){const b=el('button',className);b.type='button';if(iconName)b.append(icon(iconName));if(text)b.append(document.createTextNode(text));if(handler)b.addEventListener('click',handler);return b;}
function hydrateIcons(scope=document){scope.querySelectorAll('[data-icon]').forEach(node=>node.replaceChildren(icon(node.dataset.icon)));}
function bytes(size){if(!size)return '0 B';const unit=['B','KB','MB','GB','TB'];const i=Math.min(Math.floor(Math.log(size)/Math.log(1024)),4);return (size/1024**i).toLocaleString('ko-KR',{maximumFractionDigits:i?1:0})+' '+unit[i];}
function date(value){if(!value)return '—';const d=new Date(value);return Number.isNaN(d.valueOf())?'—':d.toLocaleDateString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit'});}
function dateFull(value){if(!value)return '—';const d=new Date(value);return Number.isNaN(d.valueOf())?'—':d.toLocaleString('ko-KR');}
function durationText(value){if(!Number.isFinite(value))return '—';if(value<60)return value.toLocaleString('ko-KR',{maximumFractionDigits:2})+'초';const seconds=Math.floor(value);const parts=[Math.floor(seconds/60)%60,seconds%60].map(number=>String(number).padStart(2,'0'));if(seconds>=3600)parts.unshift(String(Math.floor(seconds/3600)));return parts.join(':');}
function extension(item){return String(item.ext||'').replace(/^\./,'').toUpperCase()||'FILE';}
function parseTags(text){return [...new Set(text.split(/[,\n]/).map(s=>s.trim()).filter(Boolean))];}
function visibleItems(){return state.snapshot.items.filter(i=>!i.trashedAt);}
function itemById(id){return state.itemMap.get(id)||state.snapshot.items.find(i=>i.id===id)||state.items.find(i=>i.id===id);}
function selectedItems(){return [...state.selected].map(itemById).filter(Boolean);}
function count(value){return Array.isArray(value)?value.length:Number(value)||0;}
function toast(message,type='',duration=4200){const node=el('div','toast '+type,message);$('toast-container').append(node);setTimeout(()=>{node.classList.add('fade');setTimeout(()=>node.remove(),300);},duration);}
function fail(error){toast(error?.message||String(error),'error',6500);console.error(error);}
async function action(operation){try{return await operation();}catch(error){fail(error);return undefined;}}
function loading(active,text='라이브러리를 읽는 중'){state.loading=active;$('loading-text').textContent=text;$('loading').classList.toggle('hidden',!active);}

function queryFilters(){
  const filters={search:state.search,sort:state.sort,order:state.order,trash:state.section==='trash'};
  if(state.section==='recent')filters.addedAfter=new Date(Date.now()-30*86400000).toISOString();
  if(state.folderId)filters.folderId=state.folderId;
  if(state.smartFolderId)filters.smartFolderId=state.smartFolderId;
  if(state.tag)filters.tag=state.tag;
  if(state.kind)filters.kind=state.kind;
  if(state.ext)filters.ext=state.ext.replace(/^\./,'');
  if(state.minRating)filters.minRating=Number(state.minRating);
  if(state.section==='starred')filters.minRating=Math.max(filters.minRating||0,1);
  if(state.section==='unfiled')filters.unfiled=true;
  if(state.section==='untagged')filters.untagged=true;
  const advanced=state.advanced;
  for(const key of ['addedAfter','addedBefore','modifiedAfter','modifiedBefore'])if(advanced[key])filters[key]=dateBoundary(advanced[key],key.endsWith('Before'));
  const multiplier={B:1,KB:1024,MB:1024**2,GB:1024**3}[advanced.sizeUnit];
  for(const key of ['minSize','maxSize','minWidth','maxWidth','minHeight','maxHeight','minAspect','maxAspect'])if(advanced[key]!==''){const value=Number(advanced[key]);if(!Number.isFinite(value)||value<0)throw new Error('고급 필터의 숫자는 0 이상으로 입력해 주세요.');filters[key]=key.endsWith('Size')?Math.round(value*multiplier):value;}
  for(const [min,max] of [['minSize','maxSize'],['minWidth','maxWidth'],['minHeight','maxHeight'],['minAspect','maxAspect']])if(filters[min]!==undefined&&filters[max]!==undefined&&filters[min]>filters[max])throw new Error('최소값은 최대값보다 작거나 같아야 합니다.');
  if(advanced.colorEnabled){const tolerance=Number(advanced.colorTolerance);if(!Number.isFinite(tolerance)||tolerance<0||tolerance>442)throw new Error('색상 허용 차이는 0부터 442 사이로 입력해 주세요.');filters.color=advanced.color;filters.colorTolerance=tolerance;}
  const includeTags=parseTags(advanced.includeTags),excludeTags=parseTags(advanced.excludeTags);if(includeTags.length){filters.includeTags=includeTags;filters.tagsMatch=advanced.tagsMatch;}if(excludeTags.length)filters.excludeTags=excludeTags;
  if(advanced.includeFolders.length){filters.includeFolders=advanced.includeFolders;filters.foldersMatch=advanced.foldersMatch;}if(advanced.excludeFolders.length)filters.excludeFolders=advanced.excludeFolders;
  return filters;
}
function dateBoundary(value,end=false){const date=new Date(value+(end?'T23:59:59.999+09:00':'T00:00:00.000+09:00'));if(Number.isNaN(date.valueOf()))throw new Error('올바른 날짜를 선택해 주세요.');return date.toISOString();}
function dateInput(value){if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const parsed=new Date(value);return Number.isNaN(parsed.valueOf())?'':new Date(parsed.valueOf()+9*3600000).toISOString().slice(0,10);}
const advancedInputIds={addedAfter:'filter-added-after',addedBefore:'filter-added-before',modifiedAfter:'filter-modified-after',modifiedBefore:'filter-modified-before',minSize:'filter-min-size',maxSize:'filter-max-size',sizeUnit:'filter-size-unit',minWidth:'filter-min-width',maxWidth:'filter-max-width',minHeight:'filter-min-height',maxHeight:'filter-max-height',minAspect:'filter-min-aspect',maxAspect:'filter-max-aspect',color:'filter-color',colorTolerance:'filter-color-tolerance',includeTags:'filter-include-tags',excludeTags:'filter-exclude-tags',tagsMatch:'filter-tags-match',foldersMatch:'filter-folders-match'};
function readAdvancedInputs(){for(const [key,id] of Object.entries(advancedInputIds))state.advanced[key]=$(id).value;state.advanced.colorEnabled=$('filter-color-enable').checked;for(const key of ['includeFolders','excludeFolders'])state.advanced[key]=[...$(key==='includeFolders'?'filter-include-folders':'filter-exclude-folders').selectedOptions].map(option=>option.value);$('filter-color').disabled=!state.advanced.colorEnabled;$('filter-color-tolerance').disabled=!state.advanced.colorEnabled;}
function advancedCount(){const advanced=state.advanced;return ['addedAfter','addedBefore','modifiedAfter','modifiedBefore','minSize','maxSize','minWidth','maxWidth','minHeight','maxHeight','minAspect','maxAspect','includeTags','excludeTags'].filter(key=>advanced[key]!=='').length+(advanced.colorEnabled?1:0)+(advanced.includeFolders.length?1:0)+(advanced.excludeFolders.length?1:0);}
function resetAdvanced(){state.advanced=emptyAdvanced();for(const [key,id] of Object.entries(advancedInputIds))$(id).value=state.advanced[key];$('filter-color-enable').checked=false;$('filter-color').disabled=true;$('filter-color-tolerance').disabled=true;for(const id of ['filter-include-folders','filter-exclude-folders'])[...$(id).options].forEach(option=>option.selected=false);}
function renderAdvancedFolders(){for(const [key,id] of [['includeFolders','filter-include-folders'],['excludeFolders','filter-exclude-folders']]){const selected=new Set(state.advanced[key]);$(id).replaceChildren(...orderedFolders(state.snapshot.folders).map(folder=>{const option=new Option(folderLabel(folder),folder.id);option.selected=selected.has(folder.id);return option;}));}}

async function refresh({snapshot=true,showLoading=false,preserveInspector=false,resetPage=false}={}){
  const generation=++state.generation;
  if(showLoading)loading(true);
  try{
    if(snapshot){const data=await api.catalog();if(generation!==state.generation)return;state.snapshot={items:[],folders:[],smartFolders:[],tagGroups:[],settings:{},...data};}
    const filters=queryFilters(),queryKey=JSON.stringify(filters);
    if(resetPage||queryKey!==state.queryKey){state.pageStart=0;state.selected.clear();state.itemMap.clear();$('content-area').scrollTop=0;}
    let queried=await api.queryPage(filters,{offset:state.pageStart,limit:state.pageSize});if(generation!==state.generation)return;
    if(state.pageStart>=queried.total&&state.pageStart>0){state.pageStart=Math.max(0,Math.floor((queried.total-1)/state.pageSize)*state.pageSize);queried=await api.queryPage(filters,{offset:state.pageStart,limit:state.pageSize});if(generation!==state.generation)return;}
    state.items=queried.items;state.total=queried.total;state.totalBytes=queried.totalBytes;state.queryKey=queryKey;
    const retained=new Map([...state.itemMap].filter(([id])=>state.selected.has(id)).slice(0,1000));state.items.forEach(item=>retained.set(item.id,item));state.itemMap=retained;state.resultIndex=new Map(state.items.map((item,index)=>[item.id,state.pageStart+index]));
    if(snapshot&&state.selected.size){const ids=[...state.selected].slice(0,1000);for(const item of await api.getItems(ids))state.itemMap.set(item.id,item);}
    renderNavigation();renderHeading();renderItems();renderStatus();
    if(!preserveInspector||!state.dirty.size)renderInspector();await updateHistoryControls();
  }catch(error){fail(error);}finally{if(generation===state.generation)loading(false);}
}

function navigate({section='all',folderId=null,smartFolderId=null,tag=null}){
  state.section=section;state.folderId=folderId;state.smartFolderId=smartFolderId;state.tag=tag;
  state.selected.clear();state.anchor=null;state.dirty.clear();state.pageStart=0;if(!folderId&&state.sort==='manual'){state.sort='addedAt';state.order='desc';$('sort-select').value='addedAt:desc';}
  refresh({snapshot:false});
}
function navRow(label,iconName,amount,active,onClick){const row=button('',null,'nav-row'+(active?' active':''),onClick);row.append(icon(iconName),el('span','label',label));if(amount!==null)row.append(el('span','count',amount));return row;}
function orderedFolders(folders){return [...folders].sort((a,b)=>(Number.isFinite(a.order)?a.order:0)-(Number.isFinite(b.order)?b.order:0)||a.name.localeCompare(b.name,'ko'));}
function descendantFolderIds(folderId){const ids=new Set([folderId]);let changed=true;while(changed){changed=false;state.snapshot.folders.forEach(folder=>{if(ids.has(folder.parentId)&&!ids.has(folder.id)){ids.add(folder.id);changed=true;}});}return ids;}
function renderNavigation(){
  renderAdvancedFolders();
  const live=[],all=[];
  const counts=state.snapshot.counts||{};
  $('section-nav').replaceChildren(...sections.map(section=>{const row=navRow(section.label,section.icon,counts[section.id],state.section===section.id&&!state.folderId&&!state.smartFolderId,()=>navigate({section:section.id}));row.id='nav-'+section.id;return row;}));
  const folderNodes=[],folders=state.snapshot.folders;
  const visited=new Set();
  function walk(parentId,depth){
    orderedFolders(folders.filter(f=>(f.parentId||null)===parentId)).forEach(folder=>{
      if(visited.has(folder.id))return;visited.add(folder.id);
      const children=folders.some(f=>f.parentId===folder.id);
      const amount=state.snapshot.folderCounts?.[folder.id]||0;
      const linked=(state.snapshot.linkedFolders||[]).find(root=>root.id===folder.linkedRootId);
      const label=folder.name+(linked&&folder.id===linked.folderId?' · '+({ready:'연결됨',scanning:'확인 중',offline:'연결 끊김',error:'확인 필요',paused:'중지됨'}[linked.status]||'연결됨'):'');
      const row=navRow(label,linked?'link':'folder',amount,state.folderId===folder.id,()=>navigate({folderId:folder.id}));row.classList.add('folder-row');row.style.paddingLeft=10+depth*20+'px';row.dataset.folderId=folder.id;row.title=linked?linked.path:folder.name;
      const toggle=el('span','folder-toggle'+(children?'':' no-children')+(state.collapsed.has(folder.id)?' collapsed':''));toggle.append(icon('chevron-down'));toggle.addEventListener('click',e=>{e.stopPropagation();if(!children)return;state.collapsed.has(folder.id)?state.collapsed.delete(folder.id):state.collapsed.add(folder.id);renderNavigation();});row.prepend(toggle);row.addEventListener('contextmenu',event=>openFolderContext(event,folder));folderNodes.push(row);
      if(!state.collapsed.has(folder.id))walk(folder.id,depth+1);
    });
  }
  walk(null,0);
  // Keep orphan folders visible if a parent was removed or imported metadata is incomplete.
  folders.filter(f=>f.parentId&&!folders.some(p=>p.id===f.parentId)).forEach(folder=>{if(!visited.has(folder.id)){const row=navRow(folder.name,'folder',state.snapshot.folderCounts?.[folder.id]||0,state.folderId===folder.id,()=>navigate({folderId:folder.id}));row.dataset.folderId=folder.id;row.addEventListener('contextmenu',event=>openFolderContext(event,folder));folderNodes.push(row);}});
  $('folder-nav').replaceChildren(...(folderNodes.length?folderNodes:[el('div','nav-empty','컬렉션을 폴더로 나누어 보세요')]));
  const smartNodes=[],smartVisited=new Set();function walkSmart(parentId,depth){state.snapshot.smartFolders.filter(folder=>(folder.parentId||null)===parentId).forEach(folder=>{if(smartVisited.has(folder.id))return;smartVisited.add(folder.id);const row=navRow(folder.name,'smart',null,state.smartFolderId===folder.id,()=>navigate({smartFolderId:folder.id}));row.dataset.smartFolderId=folder.id;row.style.paddingLeft=10+depth*20+'px';row.addEventListener('contextmenu',event=>openSmartContext(event,folder));smartNodes.push(row);walkSmart(folder.id,depth+1);});}walkSmart(null,0);
  $('smart-nav').replaceChildren(...(smartNodes.length?smartNodes:[el('div','nav-empty','조건에 맞는 파일을 자동으로 모으세요')]));
  const tagCounts=new Map((state.snapshot.tags||[]).map(t=>[t.name,t.count]));
  const tags=[...tagCounts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'));
  const tagNodes=[],grouped=new Set();
  function tagChip(tag,amount){const node=button(tag,null,'tag-chip'+(state.tag===tag?' active':''),()=>{state.tag=state.tag===tag?null:tag;state.selected.clear();refresh({snapshot:false});});node.title=tag+' · '+amount+'개';node.dataset.tag=tag;node.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();tagManagerDialog(tag);});return node;}
  for(const group of state.snapshot.tagGroups||[]){
    const block=el('div','tag-group-block');block.dataset.tagGroupId=group.id;const heading=el('div','tag-group-heading');const name=el('span','tag-group-name');const dot=el('i','tag-group-dot');dot.style.backgroundColor=group.color||'#9688c6';name.append(dot,document.createTextNode(group.name));const edit=button('', 'settings','icon-button',()=>tagGroupDialog(group));edit.title='태그 그룹 편집';edit.setAttribute('aria-label',group.name+' 그룹 편집');heading.append(name,edit);block.append(heading);const chips=el('div','tag-group-chips');(group.tags||[]).forEach(tag=>{grouped.add(tag);chips.append(tagChip(tag,tagCounts.get(tag)||0));});if(!chips.childElementCount)chips.append(el('span','group-empty','그룹에 태그를 추가해 보세요'));block.append(chips);tagNodes.push(block);
  }
  const ungrouped=tags.filter(([tag])=>!grouped.has(tag));if(ungrouped.length){if(tagNodes.length)tagNodes.push(el('div','ungrouped-heading','그룹 없는 태그'));tagNodes.push(...ungrouped.map(([tag,amount])=>tagChip(tag,amount)));}
  $('tag-nav').replaceChildren(...(tagNodes.length?tagNodes:[el('div','nav-empty','파일에 태그를 붙여 보세요')]));
}

function renderHeading(){
  let trashActions=$('trash-actions');if(!trashActions){trashActions=el('div','inspector-actions');trashActions.id='trash-actions';const remove=button('선택 항목 영구 삭제','trash','quiet-button danger',()=>action(()=>permanentDeleteDialog()));remove.id='permanent-delete-button';const empty=button('휴지통 비우기','trash','quiet-button danger',()=>action(()=>permanentDeleteDialog(true)));empty.id='empty-trash-button';trashActions.append(remove,empty);$('view-title').parentElement.append(trashActions);}trashActions.classList.toggle('hidden',state.section!=='trash');$('permanent-delete-button').disabled=!state.selected.size;$('empty-trash-button').disabled=!state.snapshot.counts?.trash;
  let manual=$('sort-select').querySelector('option[value="manual:asc"]');if(state.folderId&&api.setFolderItemOrder){if(!manual){manual=new Option('폴더 수동 순서','manual:asc');$('sort-select').append(manual);}}else manual?.remove();$('sort-select').value=state.sort==='manual'?'manual:asc':state.sort+':'+state.order;
  let title=sections.find(s=>s.id===state.section)?.label||'모든 파일';
  let breadcrumb='라이브러리';
  if(state.folderId){const folder=state.snapshot.folders.find(f=>f.id===state.folderId);title=folder?.name||'폴더';breadcrumb='폴더';const ancestors=[];let current=folder;const visited=new Set();while(current?.parentId&&!visited.has(current.id)){visited.add(current.id);current=state.snapshot.folders.find(f=>f.id===current.parentId);if(current)ancestors.unshift(current.name);}if(ancestors.length)breadcrumb+=' / '+ancestors.join(' / ');}
  if(state.smartFolderId){title=state.snapshot.smartFolders.find(f=>f.id===state.smartFolderId)?.name||'스마트 폴더';breadcrumb='스마트 폴더';}
  $('view-title').replaceChildren(document.createTextNode(title+' '),el('span','',state.total.toLocaleString('ko-KR')));$('view-title').lastElementChild.id='view-count';$('breadcrumb').textContent=breadcrumb;
  const filters=[];
  if(state.tag)filters.push({label:'# '+state.tag,clear:()=>{state.tag=null;refresh({snapshot:false});}});
  if(state.search)filters.push({label:'검색: '+state.search,clear:()=>{state.search='';$('search-input').value='';refresh({snapshot:false});}});
  if(state.section==='recent')filters.push({label:'최근 30일',clear:null});
  const nodes=filters.map(filter=>{const pill=button(filter.label,null,'filter-pill',filter.clear);if(filter.clear)pill.append(icon('close'));else pill.disabled=true;return pill;});$('active-filter-bar').replaceChildren(...nodes);$('active-filter-bar').classList.toggle('hidden',!nodes.length);
  const advancedAmount=advancedCount();const filterCount=[state.kind,state.ext,state.minRating].filter(Boolean).length+advancedAmount;$('filter-count').textContent=filterCount;$('filter-count').classList.toggle('hidden',!filterCount);$('advanced-filter-count').textContent=advancedAmount;$('advanced-filter-count').classList.toggle('hidden',!advancedAmount);
}

function symbol(item){const node=el('div','file-symbol');node.append(icon(item.kind||'other'),el('span','',extension(item)));return node;}
function thumbnail(item,className='thumbnail'){
  const frame=el('div',className);const fallback=symbol(item);frame.append(fallback);
  const img=document.createElement('img');img.alt=item.name||item.originalName||'';img.loading='lazy';img.draggable=false;
  img.addEventListener('load',()=>{fallback.remove();});img.addEventListener('error',()=>{img.remove();if(!frame.contains(fallback))frame.append(fallback);});
  img.src=api.thumbUrl(item.id);frame.append(img);
  return frame;
}
function makeCard(item){
    const card=el('article','item-card'+(state.selected.has(item.id)?' selected':''));card.id='card-'+item.id;card.dataset.itemId=item.id;card.role='option';card.tabIndex=-1;card.setAttribute('aria-selected',state.selected.has(item.id));card.title=item.name+'\n'+extension(item)+' · '+bytes(item.size);card.style.setProperty('--aspect',item.width&&item.height?item.width/item.height:'1.3');
    const thumb=thumbnail(item);const check=el('span','selection-check');check.append(icon('check'));thumb.append(check,el('span','file-kind-badge',extension(item)));card.append(thumb);
    const information=el('div','card-information');information.append(el('div','card-name',item.name));const meta=el('div','card-meta');meta.append(el('span','',bytes(item.size)));if(item.width&&item.height)meta.append(el('span','',item.width+' × '+item.height));if(item.rating)meta.append(el('span','card-rating','★'.repeat(item.rating)));information.append(meta);
    if(item.tags?.length){const tags=el('div','card-tags');item.tags.slice(0,3).forEach(tag=>tags.append(el('span','card-tag',tag)));if(item.tags.length>3)tags.append(el('span','card-tag','+'+(item.tags.length-3)));information.append(tags);}card.append(information);
    if(state.layout==='list')card.append(el('span','list-cell',extension(item)+' · '+(kindNames[item.kind]||'기타')),el('span','list-cell',bytes(item.size)),el('span','list-cell rating list-rating','★'.repeat(item.rating||0)),el('span','list-cell list-date',date(item.addedAt)));
    card.addEventListener('click',event=>selectItem(item.id,event));card.addEventListener('dblclick',()=>openPreview(item.id));card.addEventListener('contextmenu',event=>openContext(event,item.id));
    return card;
}
let virtualLayout=null,virtualNodes=new Map(),virtualFrame=0;
function renderVirtualCards(){
 if(!virtualLayout)return;const grid=$('items-grid'),area=$('content-area'),top=Math.max(0,area.getBoundingClientRect().top-grid.getBoundingClientRect().top);
 const visible=nestVirtual.visible(virtualLayout,top,area.clientHeight),ids=new Set(visible.map(p=>p.id));
 for(const [id,node]of virtualNodes)if(!ids.has(id)){node.remove();virtualNodes.delete(id);}
 for(const p of visible){let node=virtualNodes.get(p.id);if(!node){node=makeCard(state.items[p.index]);virtualNodes.set(p.id,node);grid.append(node);}node.style.left=p.x+'px';node.style.top=p.y+'px';node.style.width=p.width+'px';}
}
function scheduleVirtual(){if(virtualFrame)return;virtualFrame=requestAnimationFrame(()=>{virtualFrame=0;renderVirtualCards();});}
function renderItems(){
 const grid=$('items-grid');grid.className='items-grid '+(state.layout==='grid'?'':state.layout);grid.replaceChildren();virtualNodes.clear();virtualLayout=null;grid.style.height='';
 if(state.items.length>80){grid.classList.add('virtualized');virtualLayout=nestVirtual.positions(state.items,{width:grid.clientWidth,cardSize:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-size'))||180,layout:state.layout});grid.style.height=Math.max(0,virtualLayout.height)+'px';renderVirtualCards();}
 else grid.replaceChildren(...state.items.map(makeCard));
  const empty=!state.items.length;$('empty-state').classList.toggle('hidden',!empty);
  if(empty){const pristine=!state.snapshot.itemCount;const trash=state.section==='trash';const filtering=state.search||state.kind||state.ext||state.minRating||state.tag||advancedCount();$('empty-title').textContent=pristine?'아이디어가 머무는 곳':trash?'휴지통이 비어 있습니다':'아직 파일이 없습니다';$('empty-description').textContent=pristine?'이미지, 동영상, 오디오와 문서를 가져와\n폴더와 태그로 나만의 컬렉션을 만들어 보세요.':trash?'휴지통으로 옮긴 파일이 여기에 표시됩니다.':filtering?'검색어와 필터를 바꾸어 다시 찾아보세요.':'파일을 가져오거나 정보 패널에서 이 폴더에 파일을 넣어 보세요.';$('empty-import-button').classList.toggle('hidden',trash||!!filtering);}
}

async function selectItem(id,event={}){
  state.focusId=id;
  const index=state.items.findIndex(i=>i.id===id);
  if(event.shiftKey&&state.anchor){const current=state.pageStart+index;if(!event.ctrlKey&&!event.metaKey)state.selected.clear();const offset=Math.min(state.anchorIndex,current),limit=Math.abs(state.anchorIndex-current)+1;const ids=await api.queryIds(queryFilters(),{offset,limit});ids.forEach(id=>state.selected.add(id));for(const item of await api.getItems(ids.slice(0,1000)))state.itemMap.set(item.id,item);}
  else if(event.ctrlKey||event.metaKey){state.selected.has(id)?state.selected.delete(id):state.selected.add(id);state.anchor=id;state.anchorIndex=state.pageStart+index;}
  else{state.selected=new Set([id]);state.anchor=id;state.anchorIndex=state.pageStart+index;}
  state.dirty.clear();ensureItemVisible(id);updateSelectionDisplay();renderInspector();renderStatus();
}
async function changePage(direction){const start=state.pageStart+direction*state.pageSize;if(start<0||start>=state.total)return;state.pageStart=start;$('content-area').scrollTop=0;await refresh({snapshot:false,preserveInspector:true});}
function ensureItemVisible(id){if(!virtualLayout)return;const pos=virtualLayout.positions.find(p=>p.id===id);if(!pos)return;const area=$('content-area');if(!virtualNodes.has(id)){area.scrollTop=Math.max(0,pos.y-80);renderVirtualCards();}}

function updateSelectionDisplay(){if($('permanent-delete-button'))$('permanent-delete-button').disabled=!state.selected.size;document.querySelectorAll('.item-card').forEach(card=>{const chosen=state.selected.has(card.dataset.itemId);card.classList.toggle('selected',chosen);card.setAttribute('aria-selected',chosen);});}
function renderStatus(){const size=state.totalBytes;$('status-count').textContent=state.total.toLocaleString('ko-KR')+'개 파일';$('selection-count').textContent=state.selected.size?state.selected.size+'개 선택':'';$('status-size').textContent=size?'· '+bytes(size):'';const pages=Math.max(1,Math.ceil(state.total/state.pageSize));$('page-controls').classList.toggle('hidden',pages<=1);$('page-prev').disabled=state.pageStart===0;$('page-next').disabled=state.pageStart+state.pageSize>=state.total;$('page-status').textContent=(Math.floor(state.pageStart/state.pageSize)+1)+' / '+pages;$('page-status').title=(state.pageStart+1)+'–'+Math.min(state.pageStart+state.pageSize,state.total)+'번째 파일';}

function field(label,id,type,value,placeholder=''){
  const group=el('label','field-group');group.append(el('span','',label));const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;else input.rows=3;input.id=id;input.value=value??'';input.placeholder=placeholder;group.append(input);return {group,input};
}
function markDirty(key){state.dirty.add(key);const save=$('inspector-save');if(save)save.disabled=false;}
function folderLabel(folder){const parts=[folder.name];const visited=new Set([folder.id]);let current=folder;while(current.parentId){const parent=state.snapshot.folders.find(f=>f.id===current.parentId);if(!parent||visited.has(parent.id))break;visited.add(parent.id);parts.unshift(parent.name);current=parent;}return parts.join(' / ');}
function renderInspector(){
  const container=$('inspector-content');container.replaceChildren();state.dirty.clear();state.tagsMode='add';state.folderMode='add';
  const items=selectedItems();if(!items.length){const empty=el('div','inspector-empty');empty.append(icon('panel'),el('span','','파일을 선택하면\n정보를 확인하고 편집할 수 있습니다.'));container.append(empty);return;}
  const batch=state.selected.size>1,item=items[0],trashed=items.every(i=>i.trashedAt);
  if(batch){const indicator=el('div','batch-indicator');indicator.append(icon('layers'),el('strong','',state.selected.size+'개 파일 선택'));container.append(indicator,el('p','batch-note','수정한 항목만 선택한 파일들에 적용됩니다. 태그와 폴더는 추가 또는 제거할 수 있습니다.'));}
  else{
    const preview=thumbnail(item,'inspector-preview');preview.append(el('span','preview-hint','Space · 미리보기'));preview.addEventListener('click',()=>openPreview(item.id));container.append(preview);
    const caption=el('div','inspector-caption');caption.append(el('span','',extension(item)+' · '+(kindNames[item.kind]||'파일')),el('span','',bytes(item.size)));container.append(caption);
    if(item.source){
      const source=el('div','linked-source-info');source.id='linked-source-info';
      const root=(state.snapshot.linkedFolders||[]).find(root=>root.id===item.source.rootId),status=item.source.metadata||{};
      source.append(el('strong','','연결된 원본'),el('small','',item.source.relativePath));
      const message=item.source.missing?'원본 파일 없음':root?.status==='offline'?'원본 폴더 연결 끊김':({saved:'태그·별점·메모를 원본에 저장함',pending:'원본 메타데이터 저장 대기',unsupported:'이 형식은 앱에만 정보를 저장합니다',error:'원본 저장 실패 · 앱 정보는 보존됨',conflict:'원본과 앱 정보 확인 필요'}[status.state]||'원본 메타데이터 확인 중');
      const display=el('span','',message);display.id='file-metadata-status';source.append(display);
      if(status.error)source.append(el('small','metadata-error',status.error));
      if(['error','conflict'].includes(status.state)&&!item.source.missing){const retry=button('현재 앱 정보를 원본에 다시 저장',null,'quiet-button',()=>showForm('원본 메타데이터 다시 저장',[el('p','','현재 앱의 태그·별점·메모로 원본의 해당 항목을 갱신합니다. 외부에서 바꾼 해당 항목은 앱 정보로 바뀝니다.')],async()=>{await api.retryFileMetadata([item.id]);await refresh();},'원본에 저장'));retry.id='retry-file-metadata';source.append(retry);}
      container.append(source);
    }
    const name=field('파일 이름','field-name','text',item.name);name.input.addEventListener('input',()=>markDirty('name'));container.append(name.group);
  }
  if(state.selected.size>items.length)container.append(el('p','batch-note','정보 표시는 선택한 자료 중 최대 1,000개를 요약합니다. 저장한 변경사항은 선택한 모든 자료에 적용됩니다.'));
  const section=el('div','inspector-section');
  const rating=el('div','field-group');rating.append(el('span','','별점'));const ratings=items.map(i=>i.rating||0);state.rating=items.length===state.selected.size&&ratings.every(v=>v===ratings[0])?ratings[0]:null;const stars=el('div','rating-buttons');stars.id='field-rating';
  for(let value=1;value<=5;value++){const star=button('★',null,state.rating>=value?'filled':'',()=>{state.rating=value;markDirty('rating');stars.querySelectorAll('[data-rating]').forEach(b=>b.classList.toggle('filled',Number(b.dataset.rating)<=value));});star.dataset.rating=value;star.title=value+'점';star.setAttribute('aria-label',value+'점');stars.append(star);}stars.append(button('지우기',null,'clear-rating',()=>{state.rating=0;markDirty('rating');stars.querySelectorAll('[data-rating]').forEach(b=>b.classList.remove('filled'));}));rating.append(stars);section.append(rating);
  const tags=field('태그','field-tags','text',batch?'':(item.tags||[]).join(', '),batch?'변경할 태그 · 쉼표로 구분':'태그 추가 · 쉼표로 구분');tags.input.addEventListener('input',()=>markDirty('tags'));
  if(batch){const modes=el('div','tags-mode');['add','remove','replace'].forEach(mode=>{const b=button({add:'추가',remove:'제거',replace:'모두 바꾸기'}[mode],null,mode==='add'?'active':'',()=>{state.tagsMode=mode;modes.querySelectorAll('button').forEach(node=>node.classList.toggle('active',node===b));if(tags.input.value)markDirty('tags');});b.dataset.mode=mode;modes.append(b);});tags.group.insertBefore(modes,tags.input);}tags.group.append(el('span','field-hint',batch?'입력한 태그에만 적용됩니다.':'태그로 파일을 빠르게 찾고 모아 보세요.'));section.append(tags.group);
  const notes=field('메모','field-notes','textarea',batch?'':item.notes,batch?'입력하면 선택한 파일의 메모를 모두 바꿉니다':'이 파일에 대한 아이디어를 남겨 보세요');notes.input.addEventListener('input',()=>markDirty('notes'));section.append(notes.group);
  const url=field('원본 URL','field-url','url',batch?'':item.url,'https://');url.input.addEventListener('input',()=>markDirty('url'));section.append(url.group);container.append(section);
  const folderSection=el('div','inspector-section'),group=el('div','field-group');group.append(el('span','','폴더'));
  if(batch){const modes=el('div','tags-mode');['add','remove','replace'].forEach(mode=>{const b=button({add:'추가',remove:'제거',replace:'모두 바꾸기'}[mode],null,mode==='add'?'active':'',()=>{state.folderMode=mode;modes.querySelectorAll('button').forEach(node=>node.classList.toggle('active',node===b));if(group.querySelector('input:checked'))markDirty('folderIds');});modes.append(b);});group.append(modes);}
  const folders=el('div','folder-checkboxes');folders.id='field-folders';
  if(!state.snapshot.folders.length){folders.append(el('span','field-hint','왼쪽의 + 버튼으로 폴더를 만들어 보세요.'));}
  state.snapshot.folders.forEach(folder=>{const label=el('label','');const box=document.createElement('input');box.type='checkbox';box.value=folder.id;box.checked=!batch&&item.folderIds?.includes(folder.id);box.addEventListener('change',()=>markDirty('folderIds'));label.append(box,document.createTextNode(folderLabel(folder)));folders.append(label);});group.append(folders);folderSection.append(group);container.append(folderSection);
  if(!batch){const details=el('div','inspector-section');const rows=[['파일 형식',item.mime||extension(item)],['파일 크기',bytes(item.size)]];if(item.width&&item.height)rows.push(['해상도',item.width+' × '+item.height]);rows.push(['추가한 날짜',dateFull(item.addedAt)],['수정한 날짜',dateFull(item.modifiedAt)]);if(item.originalName&&item.originalName!==item.name)rows.push(['원본 이름',item.originalName]);rows.forEach(([key,value])=>{const row=el('div','metadata-row');row.append(el('span','',key),el('span','',value));details.append(row);});appendMediaMetadata(details,item);container.append(details);}
  const actions=el('div','inspector-actions');if(!batch){actions.append(button('파일 위치','folder','quiet-button',()=>action(()=>api.reveal(item.id))),button('기본 앱','external','quiet-button',()=>action(()=>api.openExternal(item.id))));}
  if(api.inspectMedia){const inspect=button(mediaInspectionBusy?'추출하는 중…':'미디어 정보 추출','info','quiet-button',inspectSelectedMedia);inspect.id='inspect-media-button';inspect.disabled=mediaInspectionBusy;actions.append(inspect);}
  actions.append(button(trashed?'복원':'휴지통으로',trashed?'restore':'trash','quiet-button',()=>modifyTrash(trashed)));if(trashed)actions.append(button('영구 삭제','trash','quiet-button danger',()=>action(()=>permanentDeleteDialog())));container.append(actions);
  const savebar=el('div','inspector-savebar');const save=button(batch?'선택한 파일에 적용':'변경사항 저장',null,'primary',saveInspector);save.id='inspector-save';save.disabled=true;const reset=button('취소',null,'quiet-button',renderInspector);reset.id='inspector-reset';savebar.append(save,reset);container.append(savebar);
}
function appendMediaMetadata(details,item){
  function row(label,value,id){const node=el('div','metadata-row');const display=el('span','',value);if(id)display.id=id;node.append(el('span','',label),display);details.append(node);}
  if(Number.isFinite(item.duration))row('재생 시간',durationText(item.duration),'metadata-duration');
  if(typeof item.hasAlpha==='boolean')row('투명도',item.hasAlpha?'있음':'없음','metadata-alpha');
  if(item.previewStatus)row('미리보기',{pending:'준비 중',ready:'표시 가능',unsupported:'지원되지 않음',error:'읽기 오류'}[item.previewStatus]||item.previewStatus,'metadata-status');
  const colors=[...new Set([item.dominantColor,...(item.colors||[])].filter(Boolean))];if(colors.length){const palette=el('div','metadata-palette');palette.id='metadata-colors';palette.append(el('span','metadata-palette-label','대표 색상'));const swatches=el('div','metadata-swatches');colors.slice(0,8).forEach(color=>{const swatch=el('span','metadata-swatch');swatch.style.backgroundColor=color;swatch.title=color;swatch.dataset.color=color;swatches.append(swatch);});palette.append(swatches);details.append(palette);}
  if(item.exif&&Object.keys(item.exif).length){const exif=el('div','metadata-exif');exif.id='metadata-exif';exif.append(el('div','metadata-subheading','EXIF'));const labels={Make:'제조사',Model:'카메라',LensModel:'렌즈',ISO:'ISO',FNumber:'조리개',ExposureTime:'노출 시간',DateTimeOriginal:'촬영 날짜',Orientation:'회전 정보',ColorSpace:'색 공간'};Object.entries(item.exif).forEach(([key,value])=>{const node=el('div','metadata-row');let display=String(value);if(key==='DateTimeOriginal')display=dateFull(value);if(key==='FNumber')display='f/'+value;if(key==='ExposureTime'&&Number(value)>0)display=Number(value)<1?'1/'+Math.round(1/Number(value))+'초':value+'초';node.append(el('span','',labels[key]||key),el('span','',display));exif.append(node);});details.append(exif);}
  if(item.mediaError)details.append(el('div','metadata-error',item.mediaError));
}
function mergeMediaMetadata(id,patch){for(const collection of [state.snapshot.items,state.items]){const item=collection.find(value=>value.id===id);if(item)Object.assign(item,patch);}if(state.selected.size===1&&state.selected.has(id)&&!state.dirty.size)renderInspector();}
async function recordPreviewMetadata(item,patch){if(!api.recordMediaInfo)return;try{const result=await api.recordMediaInfo(item.id,patch);mergeMediaMetadata(item.id,result?.id?result:patch);}catch(error){console.warn('미리보기 정보 저장 실패',error);}}
async function inspectSelectedMedia(){const items=selectedItems();if(!items.length||mediaInspectionBusy)return;mediaInspectionBusy=true;const trigger=$('inspect-media-button');if(trigger){trigger.disabled=true;trigger.textContent='추출하는 중…';}let extracted=0;try{for(const item of items){try{const metadata=await api.inspectMedia(item.id);if(metadata&&Object.keys(metadata).length){mergeMediaMetadata(item.id,metadata);extracted++;}}catch(error){fail(error);}}await refresh({preserveInspector:state.dirty.size>0});toast(extracted?extracted+'개 파일의 미디어 정보를 추출했습니다.':'이 파일에서 추가로 추출할 수 있는 정보가 없습니다.',extracted?'success':'');}finally{mediaInspectionBusy=false;const current=$('inspect-media-button');if(current){current.disabled=false;current.textContent='미디어 정보 추출';}}}

async function saveInspector(){
  const items=selectedItems();if(!items.length||!state.dirty.size)return;const dirty=new Set(state.dirty),batch=state.selected.size>1;
  const patch={};if(dirty.has('name')&&!batch){const name=$('field-name').value.trim();if(!name){toast('파일 이름을 입력해 주세요.','error');$('field-name').focus();return;}patch.name=name;}
  if(dirty.has('rating'))patch.rating=state.rating??0;
  if(dirty.has('notes'))patch.notes=$('field-notes').value;
  if(dirty.has('url')){const url=$('field-url').value.trim();if(url&&!/^https?:\/\//i.test(url)){toast('원본 URL은 http:// 또는 https://로 입력해 주세요.','error');$('field-url').focus();return;}patch.url=url;}
  const tags=dirty.has('tags')?parseTags($('field-tags').value):null;
  const folders=dirty.has('folderIds')?[...$('field-folders').querySelectorAll('input:checked')].map(box=>box.value):null;
  const save=$('inspector-save');save.disabled=true;save.textContent='저장하는 중…';
  try{
    await api.updateSelection([...state.selected],patch,{tags,tagMode:batch?state.tagsMode:'replace',folders,folderMode:batch?state.folderMode:'replace'});
    toast(state.selected.size>1?state.selected.size+'개 파일의 정보를 저장했습니다.':'파일 정보를 저장했습니다.','success');await refresh();
  }catch(error){fail(error);if(save.isConnected){save.disabled=false;save.textContent=batch?'선택한 파일에 적용':'변경사항 저장';}}
}

async function importFiles(files){
  if(state.loading)return;loading(true,'파일을 독립 라이브러리에 복사하는 중');
  try{const result=files?await api.importDropped(files):await api.importFiles();if(result){const added=count(result.added),duplicates=count(result.duplicates),skipped=count(result.skipped);const messages=[];if(added)messages.push(added+'개 파일을 가져왔습니다');if(duplicates)messages.push('중복 '+duplicates+'개 제외');if(skipped)messages.push('건너뜀 '+skipped+'개');if(messages.length)toast(messages.join(' · '),added?'success':'',6500);if(skipped&&Array.isArray(result.skipped)){const first=result.skipped[0];if(first.reason)toast(first.reason,'error',7000);}if(added){state.section='all';state.folderId=null;state.smartFolderId=null;state.tag=null;state.search='';state.kind='';state.ext='';state.minRating='';$('search-input').value='';$('filter-kind').value='';$('filter-ext').value='';$('filter-rating').value='';resetAdvanced();await refresh();}}}catch(error){fail(error);}finally{loading(false);}
}

let collectionBusy=false,backgroundRefreshTimer,unsubscribeChanged=null,unsubscribeCommand=null;
async function reportCollection(result,label='자료'){
  if(result?.connected){toast('원본 폴더를 연결했습니다. 파일을 복사하지 않고 자동으로 확인합니다.','success',6500);await refresh({preserveInspector:true});return;}
  if(!result)return;const added=count(result.added),duplicates=count(result.duplicates),skipped=count(result.skipped),folders=count(result.folders),messages=[];
  if(added)messages.push(label+' '+added+'개를 가져왔습니다');if(folders)messages.push('폴더 '+folders+'개 생성');if(duplicates)messages.push('동일한 파일 '+duplicates+'개 제외');if(skipped)messages.push('건너뜀 '+skipped+'개');
  if(messages.length)toast(messages.join(' · '),added?'success':'',6500);else toast('가져올 수 있는 자료가 없습니다.');
  if(skipped&&Array.isArray(result.skipped)&&result.skipped[0]?.reason)toast(result.skipped[0].reason,'error',7000);
  if(added||folders)await refresh({preserveInspector:true});
}
function captureDialog(){
  const url=field('웹 주소','capture-url','url','','https://…');url.input.maxLength=8192;
  const title=field('이름 · 비워 두면 자동으로 지정','capture-title','text','','자료 이름');title.input.maxLength=255;
  const mode=el('label','field-group');mode.append(el('span','','수집 방식'));const select=document.createElement('select');select.id='capture-mode';select.append(new Option('웹 북마크 · 주소 저장','bookmark'),new Option('파일 · 이미지 URL 다운로드','download'),new Option('영상 URL 다운로드','video'),new Option('웹 페이지 스크린샷','screenshot'),new Option('텍스트 저장','text'));mode.append(select);
  const text=field('저장할 텍스트 · 최대 1 MiB','capture-text','textarea','','메모하거나 수집한 텍스트');text.input.rows=7;
  const folders=el('label','field-group');folders.append(el('span','','저장할 폴더'));const folder=document.createElement('select');folder.id='capture-folder';folder.append(new Option('폴더 없이 저장',''));orderedFolders(state.snapshot.folders).forEach(value=>folder.append(new Option(folderLabel(value),value.id)));folder.value=state.folderId||'';folders.append(folder);
  const tags=field('태그','capture-tags','text',state.tag||'','쉼표로 구분');const classification=el('div','capture-classification');classification.append(folders,tags.group);
  const hint=el('p','capture-mode-hint');hint.id='capture-mode-hint';
  const lookup=el('div','video-address-lookup');
  const output=field('MP4 직접 주소','capture-video-address','text','');output.input.readOnly=true;
  const status=el('p','capture-lookup-status');status.setAttribute('role','status');
  const copy=button('주소 복사',null,'quiet-button',async()=>{
    try{await api.copyVideoAddress(output.input.value);status.textContent='주소를 복사했습니다.';}
    catch(error){status.textContent=error.message;}
  });
  copy.id='copy-video-address';
  const result=el('div','video-address-result hidden');result.append(output.group,copy);
  const find=button('X 영상 직접 주소 찾기',null,'quiet-button',async()=>{
    if(!url.input.reportValidity())return;
    const requested=url.input.value.trim();
    find.disabled=true;result.classList.add('hidden');status.textContent='X 영상 주소를 확인 중…';
    try{
      const address=await api.findVideoAddress(requested);
      if(requested!==url.input.value.trim())return;
      output.input.value=address;result.classList.remove('hidden');status.textContent='';
    }catch(error){if(requested===url.input.value.trim())status.textContent=error.message.replace(/^Error invoking remote method '[^']+': Error: /,'');}
    finally{find.disabled=false;}
  });
  find.id='find-video-address';lookup.append(find,status,result);
  url.input.addEventListener('input',()=>{output.input.value='';result.classList.add('hidden');status.textContent='';});
  function updateMode(){const isText=select.value==='text';text.group.classList.toggle('hidden',!isText);text.input.disabled=!isText;text.input.required=isText;url.input.required=!isText;hint.textContent={bookmark:'주소와 제목을 텍스트 파일로 저장합니다. 원본 페이지 내용을 내려받지는 않습니다.',download:'직접 다운로드할 파일이나 이미지의 HTTP/HTTPS 주소를 입력해 주세요. 최대 50 MiB까지 가져옵니다.',video:'영상 파일의 직접 주소 또는 공개 X 영상 게시물 링크를 입력한 뒤 영상 다운로드를 누르세요. 최대 2 GiB까지 저장합니다.',screenshot:'별도의 웹 캡처 세션으로 페이지를 엽니다. 기존 브라우저 로그인과 쿠키는 공유하지 않습니다. 로그인한 현재 화면은 브라우저 확장에서 캡처해 주세요.',text:'입력한 내용을 텍스트 파일로 저장합니다. 출처 주소는 선택 사항입니다.'}[select.value];lookup.classList.toggle('hidden',select.value!=='video');formSubmitButton().textContent=select.value==='video'?'영상 다운로드':'수집하기';}
  select.addEventListener('change',updateMode);
  showForm('웹 · 텍스트 수집',[url.group,title.group,mode,hint,lookup,text.group,classification],async()=>{
    if(collectionBusy)throw new Error('진행 중인 수집이 끝난 뒤 다시 시도해 주세요.');collectionBusy=true;const submit=formSubmitButton();submit.textContent=select.value==='screenshot'?'웹 페이지를 캡처하는 중…':'자료를 수집하는 중…';
    try{
      const input={url:url.input.value.trim(),title:title.input.value.trim(),mode:select.value,folderId:folder.value||null,tags:parseTags(tags.input.value)};
      if(input.mode==='video'){
        await api.captureEnqueue(input);
        $('form-dialog').close();
        $('capture-queue-button').click();
      }else{
        if(input.mode==='text')input.text=text.input.value;
        await reportCollection(await api.capture(input),'수집 자료');
      }
    }finally{collectionBusy=false;}
  },'수집하기');$('form-dialog').classList.add('capture-dialog');formSubmitButton().dataset.captureAction='submit';updateMode();
}
async function pasteClipboard(){
  if(collectionBusy||state.loading)return;collectionBusy=true;const trigger=$('paste-button');trigger.disabled=true;loading(true,'클립보드 자료를 가져오는 중');
  try{await reportCollection(await api.pasteClipboard(),'클립보드 자료');}catch(error){fail(error);}finally{collectionBusy=false;trigger.disabled=false;loading(false);}
}
async function importFolder(){if(collectionBusy||state.loading)return;collectionBusy=true;loading(true,'원본 폴더를 연결하는 중');try{await reportCollection(await api.importFolder(),'폴더 자료');}catch(error){fail(error);}finally{collectionBusy=false;loading(false);}}
function onLibraryChanged(event){
  clearTimeout(backgroundRefreshTimer);backgroundRefreshTimer=setTimeout(async()=>{
    await refresh({preserveInspector:true});const reason=event?.reason;
    if(reason==='api'||reason==='plugin')toast('외부 연동으로 라이브러리가 갱신되었습니다.'+(state.dirty.size?' 작성 중인 정보는 유지했습니다.':''),'success');
  },180);
}
function similarDialog(){
  const controls=el('div','similar-controls');const modeGroup=el('label','field-group');modeGroup.append(el('span','','검토할 자료'));const mode=document.createElement('select');mode.id='similar-mode';mode.append(new Option('비슷한 이미지','visual'),new Option('내용이 완전히 같은 파일','exact'));modeGroup.append(mode);controls.append(modeGroup);
  const settings=el('details','similar-settings');settings.id='similar-settings';settings.append(el('summary','','유사도 설정'));const settingGrid=el('div','similar-settings-grid');
  const hash=field('이미지 형태 차이 · 0~16','similar-max-distance','number',6);hash.input.min=0;hash.input.max=16;hash.input.step=1;
  const color=field('대표 색상 차이 · 0~442','similar-color-distance','number',90);color.input.min=0;color.input.max=442;color.input.step=1;
  const aspect=field('가로/세로 비율 허용 차이','similar-aspect-tolerance','number',.2);aspect.input.min=0;aspect.input.max=1;aspect.input.step=.01;
  settingGrid.append(hash.group,color.group,aspect.group);const analyzeLabel=el('label','similar-analyze');const analyze=document.createElement('input');analyze.type='checkbox';analyze.id='similar-analyze';analyze.checked=true;analyzeLabel.append(analyze,el('span','','아직 분석하지 않은 지원 이미지를 먼저 분석'));settings.append(settingGrid,analyzeLabel);
  const scan=button('검토할 자료 찾기','search','primary',runScan);scan.id='similar-scan-button';controls.append(scan);
  const explanation=el('p','','대표 이미지와 후보를 직접 비교해 주세요. 기본 선택은 없으며 선택한 후보만 확인 후 휴지통으로 이동합니다. 비슷하다는 판정은 같은 파일임을 보장하지 않습니다.');explanation.id='similar-explanation';
  const summary=el('div','similar-summary','찾기를 누르면 현재 라이브러리의 자료를 검토합니다.');summary.id='similar-summary';const results=el('div','similar-results');results.id='similar-results';const footer=el('div','similar-selectionbar');const selectedCount=el('span','','선택한 후보 없음');selectedCount.id='similar-selection-count';const trash=button('선택한 후보를 휴지통으로','trash','quiet-button danger',()=>confirmSimilarTrash([...selected]));trash.id='similar-trash-button';trash.disabled=true;footer.append(selectedCount,trash);
  let groups=[],groupIndex=0,candidateStart=0,busy=false,scanGeneration=0;const selected=new Set(),candidateSize=48;
  function updateSelection(){selectedCount.textContent=selected.size?'후보 '+selected.size+'개 선택':'선택한 후보 없음';trash.disabled=busy||!selected.size;}
  function previewItem(item){if(!state.itemMap.has(item.id))state.itemMap.set(item.id,item);openPreview(item.id);}
  function card(item,reference=false){
    const node=el('div','similar-card'+(reference?' reference':''));node.dataset.similarItem=item.id;const preview=thumbnail(item,'similar-thumb');preview.addEventListener('click',()=>previewItem(item));preview.title='미리보기';const description=el('div','similar-card-info');description.append(el('strong','',item.name),el('small','',extension(item)+' · '+bytes(item.size)),el('small','',item.width&&item.height?item.width+' × '+item.height:'해상도 정보 없음'));
    if(reference){const badge=el('span','similar-reference-badge','대표 · 유지');badge.dataset.similarReference=item.id;description.append(badge);}else{const label=el('label','similar-candidate-choice');const check=document.createElement('input');check.type='checkbox';check.dataset.similarCandidate=item.id;check.checked=selected.has(item.id);check.addEventListener('change',()=>{if(check.checked)selected.add(item.id);else selected.delete(item.id);node.classList.toggle('selected',check.checked);updateSelection();});label.append(check,el('span','','휴지통 후보로 선택'));description.append(label);node.classList.toggle('selected',check.checked);}node.append(preview,description);return node;
  }
  function renderResults(){
    results.replaceChildren();if(!groups.length){results.append(el('p','management-empty','검토할 후보 그룹이 없습니다.'));updateSelection();return;}
    groupIndex=Math.max(0,Math.min(groupIndex,groups.length-1));const group=groups[groupIndex],reference=group.items.find(item=>item.id===group.referenceId)||group.items[0],candidates=group.items.filter(item=>item.id!==reference.id);
    const navigation=el('div','similar-navigation');const prev=button('이전 그룹','chevron-left','quiet-button',()=>{groupIndex--;candidateStart=0;renderResults();});prev.id='similar-group-prev';prev.disabled=groupIndex===0;const next=button('다음 그룹','chevron-right','quiet-button',()=>{groupIndex++;candidateStart=0;renderResults();});next.id='similar-group-next';next.disabled=groupIndex>=groups.length-1;const position=el('span','','그룹 '+(groupIndex+1)+' / '+groups.length);position.id='similar-group-status';navigation.append(prev,position,next);results.append(navigation);
    const section=el('section','similar-group');section.dataset.similarGroup=String(groupIndex);section.append(el('h3','','대표와 후보 '+candidates.length+'개'),card(reference,true));const grid=el('div','similar-candidate-grid');for(const item of candidates.slice(candidateStart,candidateStart+candidateSize))grid.append(card(item));section.append(grid);
    if(candidates.length>candidateSize){const pages=el('div','similar-navigation');const before=button('이전 후보','chevron-left','quiet-button',()=>{candidateStart-=candidateSize;renderResults();});before.id='similar-candidate-prev';before.disabled=candidateStart===0;const after=button('다음 후보','chevron-right','quiet-button',()=>{candidateStart+=candidateSize;renderResults();});after.id='similar-candidate-next';after.disabled=candidateStart+candidateSize>=candidates.length;const position=el('span','',(candidateStart+1)+'–'+Math.min(candidates.length,candidateStart+candidateSize)+' / '+candidates.length);position.id='similar-candidate-status';pages.append(before,position,after);section.append(pages);}results.append(section);updateSelection();
  }
  async function runScan(){
    if(busy)return;busy=true;const generation=++scanGeneration;scan.disabled=true;scan.textContent='분석 · 후보 검색 중…';mode.disabled=true;settings.querySelectorAll('input').forEach(input=>input.disabled=true);summary.textContent='지원 이미지의 정보를 분석하고 후보를 찾고 있습니다…';updateSelection();
    try{
      let result;if(mode.value==='exact'){const found=await api.findExactDuplicates();groups=(Array.isArray(found)?found:[]).map(values=>({items:(Array.isArray(values)?values:values.items||[]).filter(item=>!item.trashedAt)})).filter(group=>group.items.length>1).map(group=>({...group,referenceId:group.items[0].id}));summary.textContent='완전히 같은 내용의 파일 '+groups.length+'개 그룹 · 동일 파일의 반복 가져오기는 자동으로 제외됩니다.';}
      else{result=await api.findSimilar({maxDistance:Number(hash.input.value),colorDistance:Number(color.input.value),aspectTolerance:Number(aspect.input.value),analyze:analyze.checked});groups=(result.groups||[]).filter(group=>group.items?.length>1);summary.textContent='분석된 이미지 '+count(result.analyzed)+'개 · 비교에서 제외된 미분석 이미지 '+count(result.unprocessed)+'개 · 후보 '+groups.length+'개 그룹';if(count(result.unprocessed))summary.append(el('small','','SVG 등 형태 분석을 지원하지 않거나 읽을 수 없는 이미지는 비교에서 제외됩니다. 미디어 정보 추출로 지원 여부를 확인할 수 있습니다.'));}
      if(generation!==scanGeneration||!results.isConnected||!$('form-dialog').open)return;selected.clear();groupIndex=0;candidateStart=0;renderResults();await refresh({preserveInspector:true});
    }catch(error){if(results.isConnected){groups=[];selected.clear();results.replaceChildren(el('p','backup-error',error.message||'후보를 찾을 수 없습니다.'));summary.textContent='분석을 완료하지 못했습니다.';}}
    finally{busy=false;if(scan.isConnected){scan.disabled=false;scan.textContent='다시 찾기';mode.disabled=false;settings.querySelectorAll('input').forEach(input=>input.disabled=false);updateSelection();}}
  }
  mode.addEventListener('change',()=>{settings.classList.toggle('hidden',mode.value==='exact');groups=[];selected.clear();results.replaceChildren();summary.textContent='찾기를 누르면 선택한 방식으로 다시 검토합니다.';updateSelection();});
  showForm('유사 이미지 · 중복 파일 검토',[controls,settings,explanation,summary,results,footer],async()=>{},'닫기');$('form-dialog').classList.add('similar-dialog');
}
function confirmSimilarTrash(ids){
  if(!ids.length)return;const explanation=el('p','','직접 선택한 후보 '+ids.length+'개를 휴지통으로 옮깁니다. 각 그룹의 대표 파일은 유지합니다. 파일은 영구 삭제되지 않으며 라이브러리 휴지통에서 복원할 수 있습니다.');explanation.id='similar-trash-explanation';const names=el('div','similar-trash-names');for(const id of ids.slice(0,30))names.append(el('div','',itemById(id)?.name||id));if(ids.length>30)names.append(el('small','','외 '+(ids.length-30)+'개'));
  showForm('선택한 후보를 휴지통으로 이동',[explanation,names],async()=>{await api.trashItems(ids);if(ids.includes(state.previewId))closePreview(true);if([...state.selected].some(id=>ids.includes(id)))state.dirty.clear();await refresh({preserveInspector:true});toast('선택한 후보 '+ids.length+'개를 휴지통으로 옮겼습니다.','success');},'휴지통으로 이동');formSubmitButton().id='confirm-similar-trash-button';
}
function integrationDialog(){
  const status=el('div','integration-status','로컬 연동 상태를 읽는 중…');status.id='api-status';const url=field('확장 프로그램의 서버 주소','api-url','text','');url.input.readOnly=true;url.input.spellcheck=false;const token=field('인증 토큰 · Authorization: Bearer <토큰>','api-token','password','');token.input.readOnly=true;token.input.autocomplete='off';token.input.spellcheck=false;
  const tokenActions=el('div','integration-token-actions');const show=button('토큰 표시',null,'quiet-button',()=>{const hidden=token.input.type==='password';token.input.type=hidden?'text':'password';show.textContent=hidden?'토큰 숨기기':'토큰 표시';});show.id='api-show-token';const copy=button('토큰 복사',null,'quiet-button',()=>action(async()=>{if(!token.input.value)return;await api.copyAPIToken();toast('인증 토큰을 클립보드에 복사했습니다.','success');}));copy.id='api-copy-token';tokenActions.append(show,copy);token.group.append(tokenActions);
  const controls=el('div','integration-actions');const start=button('연동 시작','link','primary',()=>changeService(true));start.id='start-api-button';const stop=button('연동 중지','close','quiet-button',()=>changeService(false));stop.id='stop-api-button';start.disabled=true;stop.disabled=true;controls.append(start,stop);let busy=false;
  function present(info){if(!status.isConnected||!$('form-dialog').open)return;status.textContent=info.running?'로컬 API 실행 중 · 브라우저 확장에서 수집 가능':'로컬 API 중지됨';status.dataset.running=String(!!info.running);status.classList.toggle('running',!!info.running);url.input.value=info.url||'';token.input.value=info.token||'';start.disabled=busy||!!info.running;stop.disabled=busy||!info.running;copy.disabled=!info.token;}
  async function changeService(enabled){if(busy)return;busy=true;start.disabled=true;stop.disabled=true;status.textContent=enabled?'로컬 API를 시작하는 중…':'로컬 API를 중지하는 중…';try{const info=await(enabled?api.startAPI():api.stopAPI());busy=false;present(info);toast(enabled?'브라우저 연동을 시작했습니다.':'브라우저 연동을 중지했습니다.','success');}catch(error){busy=false;fail(error);try{present(await api.apiInfo());}catch{status.textContent='연동 상태를 확인할 수 없습니다.';start.disabled=false;}}}
  showForm('브라우저 확장 · 로컬 API',[el('p','','독립 브라우저 확장 설정에 아래 서버 주소와 토큰을 입력하면 현재 페이지의 북마크·선택 텍스트·이미지·화면을 수집할 수 있습니다. 확장 프로그램은 직접 설치해 주세요.'),status,url.group,token.group,controls,el('p','integration-note','이 PC의 127.0.0.1에서만 연결을 받습니다. 로그인한 페이지 화면은 확장의 현재 화면 캡처를 사용해 주세요. 앱의 웹 URL 캡처 세션은 브라우저 쿠키를 공유하지 않습니다.')],async()=>{},'닫기');$('form-dialog').classList.add('integration-dialog');api.apiInfo().then(present).catch(error=>{if(status.isConnected){status.textContent='연동 상태를 읽을 수 없습니다.';fail(error);}});
}

let historyBusy=false,historyGeneration=0;
async function updateHistoryControls(){
  if(!api.getHistoryInfo)return;const generation=++historyGeneration;
  try{const history=await api.getHistoryInfo();if(generation!==historyGeneration)return;$('undo-button').disabled=historyBusy||!history.canUndo;$('redo-button').disabled=historyBusy||!history.canRedo;$('undo-button').title='메타데이터 실행 취소 (Ctrl+Z) · '+history.undoCount+'단계';$('redo-button').title='메타데이터 다시 실행 (Ctrl+Shift+Z) · '+history.redoCount+'단계';$('history-status').textContent='기록 '+history.undoCount+' / '+(history.maxSteps||10);$('history-status').title='현재 세션의 메타데이터 기록 · 파일 내용과 설정은 되돌리지 않습니다. 가져오기를 완료하면 기록을 비웁니다.';$('history-status').classList.toggle('hidden',!history.undoCount&&!history.redoCount);}catch{$('undo-button').disabled=true;$('redo-button').disabled=true;}
}
async function changeHistory(redo=false){
  if(historyBusy)return;if(annotationEditor?.isDirty()){toast('주석 편집을 저장하거나 취소한 뒤 메타데이터 기록을 되돌려 주세요.');return;}historyBusy=true;$('undo-button').disabled=true;$('redo-button').disabled=true;
  try{const result=await(redo?api.redoMetadata():api.undoMetadata());if(result.changed){const previewId=state.previewId;await refresh({preserveInspector:true});if(previewId){const item=itemById(previewId);if(item&&!item.trashedAt)openPreview(previewId,true);else closePreview(true);}toast(redo?'메타데이터 변경을 다시 실행했습니다.':'메타데이터 변경을 실행 취소했습니다.','success');}else toast(redo?'다시 실행할 기록이 없습니다.':'실행 취소할 기록이 없습니다.');}catch(error){fail(error);}finally{historyBusy=false;await updateHistoryControls();}
}
async function selectAllItems(){const generation=state.generation,ids=await api.queryIds(queryFilters());if(generation!==state.generation)return;const items=await api.getItems(ids.slice(0,1000));if(generation!==state.generation)return;state.selected=new Set(ids);state.itemMap=new Map([...state.items,...items].map(item=>[item.id,item]));updateSelectionDisplay();renderStatus();renderInspector();}
function dispatchCommand(event){
  const command=event?.command;const editing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
  if(command==='select-all'){if(!editing&&!$('form-dialog').open&&!$('preview-dialog').open)selectAllItems();return;}
  if(['undo','redo'].includes(command)){if(!editing)changeHistory(command==='redo');return;}
  const visual={'layout-grid':()=>setLayout('grid'),'layout-list':()=>setLayout('list'),'theme-dark':()=>setTheme('dark'),'theme-light':()=>setTheme('light'),'toggle-inspector':()=>toggleInspector()};if(visual[command]){visual[command]();return;}
  if($('form-dialog').open){toast('현재 창을 닫은 뒤 다른 명령을 실행해 주세요.');return;}
  const commands={import:()=>importFiles(),'import-folder':importFolder,'new-folder':folderDialog,capture:captureDialog,paste:pasteClipboard,similar:similarDialog,backup:libraryToolsDialog,integration:integrationDialog,plugins:pluginsDialog};if(commands[command])commands[command]();
}
function pluginsDialog(){
  const description=el('p','','Nest 전용 선언형 명령으로 태그와 스마트 폴더 같은 메타데이터 작업을 실행합니다. 임의 프로그램 코드를 실행하지 않으며 기존 Eagle 플러그인과 호환되지 않습니다.');description.id='plugins-explanation';const selection=el('div','management-summary','현재 선택한 자료 '+state.selected.size+'개');const list=el('div','plugins-list');list.id='plugins-list';const errors=el('div','plugins-errors');errors.id='plugins-errors';
  list.append(el('div','backup-loading','플러그인 목록을 읽는 중…'));showForm('Nest 플러그인 명령',[description,selection,list,errors],async()=>{},'닫기');$('form-dialog').classList.add('plugins-dialog');
  api.listPlugins().then(result=>{
    if(!list.isConnected||!$('form-dialog').open)return;list.replaceChildren();if(!result.plugins?.length)list.append(el('p','management-empty','등록된 Nest 플러그인이 없습니다.'));
    let busy=false;for(const plugin of result.plugins||[]){const section=el('section','plugin-section');section.dataset.pluginId=plugin.id;section.append(el('h3','',plugin.name||plugin.id));if(plugin.description)section.append(el('p','',plugin.description));const commands=el('div','plugin-commands');for(const command of plugin.commands||[]){const trigger=button(command.label||command.id,'plugin','quiet-button',async()=>{if(busy)return;busy=true;list.querySelectorAll('[data-plugin-command]').forEach(button=>button.disabled=true);const label=trigger.textContent;trigger.textContent='명령을 실행하는 중…';try{await api.runPlugin(plugin.id,command.id,{ids:[...state.selected]});await refresh({preserveInspector:true});toast((command.label||command.id)+' 명령을 실행했습니다.','success');}catch(error){fail(error);}finally{busy=false;if(list.isConnected){list.querySelectorAll('[data-plugin-command]').forEach(button=>button.disabled=false);trigger.textContent=label;}}});trigger.dataset.pluginId=plugin.id;trigger.dataset.pluginCommand=command.id;trigger.title=command.description||'';commands.append(trigger);}if(!plugin.commands?.length)commands.append(el('span','management-empty','사용할 수 있는 명령이 없습니다.'));section.append(commands);list.append(section);}
    for(const error of result.errors||[]){const row=el('div','plugin-error');row.append(el('strong','',error.path||'플러그인'),el('span','',error.error||'플러그인 선언을 읽을 수 없습니다.'));errors.append(row);}
  }).catch(error=>{if(list.isConnected)list.replaceChildren(el('p','backup-error',error.message||'플러그인 목록을 읽을 수 없습니다.'));});
}

async function modifyTrash(restore=false){
  const ids=[...state.selected];if(!ids.length)return;
  try{await (restore?api.restoreItems(ids):api.trashItems(ids));toast(ids.length+'개 파일을 '+(restore?'복원했습니다.':'휴지통으로 옮겼습니다.'),'success');state.selected.clear();closePreview(true);await refresh();}catch(error){fail(error);}
}

async function permanentDeleteDialog(empty=false){
  if(state.section!=='trash')return;
  const ids=empty?await api.queryIds({trash:true}):[...state.selected];
  if(!ids.length)return;
  const explanation=el('p','','휴지통의 '+ids.length.toLocaleString('ko-KR')+'개 자료와 저장된 AI 검색 데이터를 영구 삭제합니다. 복원하거나 실행 취소할 수 없습니다. 연결된 원본 파일과 기존 백업은 유지됩니다. 연결 항목은 앱 목록에서 제거되며 자동으로 다시 추가되지 않습니다.');explanation.id='permanent-delete-explanation';
  showForm(empty?'휴지통 비우기':'선택 항목 영구 삭제',[explanation],async()=>{
    closePreview(true);const result=await api.permanentlyDelete(ids);
    state.selected.clear();state.dirty.clear();state.itemMap.clear();state.resultIndex.clear();state.items=[];state.snapshot.items=[];state.pageStart=0;state.focusId=null;state.anchor=null;
    await refresh({resetPage:true});toast(result.deletedCount+'개 자료와 저장된 벡터를 영구 삭제했습니다.','success');if(result.cacheWarning)toast(result.cacheWarning,'error',6500);
  },'영구 삭제');formSubmitButton().id='confirm-permanent-delete-button';
}

function closeContext(){$('context-menu').classList.add('hidden');}
function positionContext(event){const menu=$('context-menu');menu.classList.remove('hidden');const box=menu.getBoundingClientRect();menu.style.left=Math.max(5,Math.min(event.clientX,window.innerWidth-box.width-10))+'px';menu.style.top=Math.max(5,Math.min(event.clientY,window.innerHeight-box.height-10))+'px';}
function openFolderContext(event,folder){
  event.preventDefault();event.stopPropagation();const menu=$('context-menu');menu.replaceChildren();const title=el('div','menu-title',folder.name);menu.append(title);
  function entry(id,label,iconName,handler,className=''){const node=button(label,iconName,className,()=>{closeContext();handler();});node.id=id;node.dataset.folderAction=id.replace('folder-context-','');menu.append(node);return node;}
  if(folder.linkedRootId){entry('folder-context-linked','원본 폴더 연결 관리','link',()=>action(()=>linkedFoldersDialog()));entry('folder-context-autotags','자동 태그 편집','tag',()=>editFolderDialog(folder,'folder-edit-autotags'));positionContext(event);return;}
  entry('folder-context-rename','이름 바꾸기','folder',()=>editFolderDialog(folder,'folder-edit-name'));
  entry('folder-context-move','상위 폴더 바꾸기','layers',()=>editFolderDialog(folder,'folder-edit-parent'));
  entry('folder-context-autotags','자동 태그 편집','tag',()=>editFolderDialog(folder,'folder-edit-autotags'));
  menu.append(el('div','menu-separator'));const siblings=orderedFolders(state.snapshot.folders.filter(value=>(value.parentId||null)===(folder.parentId||null))),index=siblings.findIndex(value=>value.id===folder.id);
  entry('folder-context-up','위로 이동','chevron-up',()=>reorderFolder(folder,-1)).disabled=index<=0;
  entry('folder-context-down','아래로 이동','chevron-down',()=>reorderFolder(folder,1)).disabled=index<0||index>=siblings.length-1;
  menu.append(el('div','menu-separator'));entry('folder-context-delete','폴더 분류 삭제','trash',()=>deleteFolderDialog(folder),'danger');positionContext(event);
}
async function reorderFolder(folder,direction){
  const siblings=orderedFolders(state.snapshot.folders.filter(value=>(value.parentId||null)===(folder.parentId||null))),index=siblings.findIndex(value=>value.id===folder.id),target=index+direction;
  if(index<0||target<0||target>=siblings.length)return;[siblings[index],siblings[target]]=[siblings[target],siblings[index]];
  await action(async()=>{for(let order=0;order<siblings.length;order++)await api.updateFolder(siblings[order].id,{order});await refresh();toast('폴더 순서를 변경했습니다.','success');});
}
function openContext(event,id){
  event.preventDefault();event.stopPropagation();if(!state.selected.has(id))selectItem(id);const item=itemById(id),menu=$('context-menu');menu.replaceChildren();
  if(state.selected.size===1){menu.append(button('미리보기','image','',()=>{closeContext();openPreview(id);}),button('기본 앱에서 열기','external','',()=>{closeContext();action(()=>api.openExternal(id));}),button('파일 위치 보기','folder','',()=>{closeContext();action(()=>api.reveal(id));}),el('div','menu-separator'));}
  if(!item.trashedAt)menu.append(button('별점 ★ 주기','star','',async()=>{closeContext();await action(async()=>{await api.updateItems([...state.selected],{rating:1});await refresh();});}));
  if(manualOrderAvailable()){const ids=state.items.map(value=>value.id);const selected=state.selected;const up=button('폴더 순서 위로 이동','chevron-up','',()=>{closeContext();reorderItems(-1);});up.id='item-order-up';up.disabled=!ids.some((value,index)=>index>0&&selected.has(value)&&!selected.has(ids[index-1]));const down=button('폴더 순서 아래로 이동','chevron-down','',()=>{closeContext();reorderItems(1);});down.id='item-order-down';down.disabled=!ids.some((value,index)=>index<ids.length-1&&selected.has(value)&&!selected.has(ids[index+1]));menu.append(up,down);}
  menu.append(button(item.trashedAt?'복원':'휴지통으로 옮기기',item.trashedAt?'restore':'trash',item.trashedAt?'':'danger',()=>{closeContext();modifyTrash(!!item.trashedAt);}));if(item.trashedAt)menu.append(button('영구 삭제','trash','danger',()=>action(()=>permanentDeleteDialog())));positionContext(event);
}
function manualOrderAvailable(){return !!(api.setFolderItemOrder&&state.folderId&&state.sort==='manual'&&!state.search&&!state.tag&&!state.kind&&!state.ext&&!state.minRating&&!advancedCount());}
async function reorderItems(direction){if(!manualOrderAvailable()||!state.selected.size)return;const ids=await api.queryIds(queryFilters());if(direction<0){for(let index=1;index<ids.length;index++)if(state.selected.has(ids[index])&&!state.selected.has(ids[index-1]))[ids[index-1],ids[index]]=[ids[index],ids[index-1]];}else{for(let index=ids.length-2;index>=0;index--)if(state.selected.has(ids[index])&&!state.selected.has(ids[index+1]))[ids[index],ids[index+1]]=[ids[index+1],ids[index]];}await action(async()=>{await api.setFolderItemOrder(state.folderId,ids);await refresh();if(state.focusId)ensureItemVisible(state.focusId);toast('폴더의 파일 순서를 저장했습니다.','success');});}

let textPreviewController=null,previewDisposer=null,previewGeneration=0,annotationEditor=null;
function disposePreview(){previewGeneration++;annotationEditor=null;if(textPreviewController){textPreviewController.abort();textPreviewController=null;}if(previewDisposer){try{previewDisposer();}catch(error){console.warn(error);}previewDisposer=null;}const media=$('preview-content').querySelector('video,audio');if(media){media.pause();media.removeAttribute('src');media.load();}}
async function openPreview(id,force=false){
  if(!force&&annotationEditor?.isDirty()){requestPreviewExit(()=>openPreview(id,true));return;}
  disposePreview();const generation=previewGeneration;
  let item=itemById(id);if(!item){try{[item]=await api.getItems([id]);if(generation!==previewGeneration)return;state.itemMap.set(id,item);}catch(error){fail(error);return;}}if(!item)return;state.previewId=id;const content=$('preview-content');content.replaceChildren();$('preview-name').textContent=item.name;$('preview-details').textContent=[extension(item),bytes(item.size),item.width&&item.height?item.width+' × '+item.height:null].filter(Boolean).join(' · ');
  const source=api.mediaUrl(id);let media;
  const ext=String(item.ext).replace(/^\./,'').toLowerCase();
  if(NestImages.candidate(item)){const converted=NestImages.converted(item);media=imagePreview(item,converted?api.previewUrl(id):source,generation,converted);NestImages.attach(media,item,{current:()=>generation===previewGeneration,beforeSceneChange:next=>requestPreviewExit(next),source,preview:api.previewUrl(id)});}
  else if(item.kind==='font'||['ttf','otf','woff','woff2'].includes(ext)){media=el('div','font-preview');loadFontPreview(item,source,media,generation);}
  else if(['obj','stl','glb'].includes(ext)){if(!Number.isFinite(item.size)||item.size>50*1024*1024)media=unsupported(item,'3D 미리보기는 50 MiB 이하 OBJ·STL·내장 자료가 포함된 GLB를 지원합니다.');else{media=el('div','model-preview');const hint=el('div','model-preview-hint','드래그로 회전 · 휠로 확대/축소 · 오른쪽 버튼으로 이동');const canvas=el('div','model-preview-container');canvas.id='model-preview-container';const pending=el('div','text-preview-loading');pending.append(el('span','spinner'),el('span','','3D 모델을 읽는 중…'));canvas.append(pending);media.append(hint,canvas);loadModelPreview(item,source,canvas,generation);}}
  else if(item.kind==='video'||item.kind==='audio'){media=document.createElement(item.kind);media.id='preview-media';media.src=source;media.controls=true;media.autoplay=false;media.preload='metadata';media.addEventListener('loadedmetadata',()=>{const patch={previewStatus:'ready'};if(Number.isFinite(media.duration)&&media.duration>=0)patch.duration=media.duration;if(item.kind==='video'&&Number.isFinite(media.videoWidth)&&media.videoWidth>0&&Number.isFinite(media.videoHeight)&&media.videoHeight>0){patch.width=media.videoWidth;patch.height=media.videoHeight;}recordPreviewMetadata(item,patch);});media.addEventListener('error',()=>{if(generation!==previewGeneration)return;media.remove();content.append(unsupported(item,'이 미디어의 코덱을 내장 재생기가 읽을 수 없습니다. 기본 앱에서 열어 확인해 주세요.'));});}
  else if(String(item.ext).replace(/^\./,'').toLowerCase()==='pdf'){media=document.createElement('iframe');media.title=item.name;media.src=source;}
  else if(item.kind==='document'&&['txt','md','json'].includes(String(item.ext).replace(/^\./,'').toLowerCase())){
    if(!Number.isFinite(item.size)||item.size>1024*1024)media=unsupported(item,'텍스트 미리보기는 1 MiB 이하 파일을 지원합니다.');
    else{media=el('div','text-preview');const pending=el('div','text-preview-loading');pending.append(el('span','spinner'),el('span','','텍스트를 읽는 중…'));media.append(pending);loadTextPreview(item,source,media);}
  }
  else media=unsupported(item,unsupportedReason(ext));
  content.append(media);const index=state.pageStart+state.items.findIndex(i=>i.id===id);$('preview-position').textContent=(index+1)+' / '+state.total;$('preview-prev').disabled=index<=0;$('preview-next').disabled=index>=state.total-1;if(!$('preview-dialog').open)$('preview-dialog').showModal();
}
function unsupportedReason(ext){if(['arw','cr2','cr3','nef','nrw','orf','raf','rw2','dng','pef','srw'].includes(ext))return '카메라 RAW 디코더가 연결되지 않아 내장 미리보기를 표시할 수 없습니다.';if(['ai','eps'].includes(ext))return 'Illustrator·PostScript 렌더러가 연결되지 않아 이 형식을 표시할 수 없습니다.';if(ext==='fig')return '로컬 FIG 파일의 완전한 렌더링은 미지원입니다. Figma에서 PNG·SVG·PDF로 내보낸 파일을 가져올 수 있습니다.';if(['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp'].includes(ext))return 'Office 문서 변환기가 연결되지 않았습니다. 기본 앱에서 문서를 열 수 있습니다.';if(ext==='fbx')return 'FBX 로더는 아직 연결되지 않았습니다. OBJ·STL·내장 자료가 포함된 GLB를 사용할 수 있습니다.';if(ext==='gltf')return '여러 외부 자료를 참조하는 GLTF는 아직 표시하지 않습니다. 내장 자료가 포함된 GLB를 사용할 수 있습니다.';if(ext==='blend')return 'Blender 파일의 전용 렌더러가 아직 연결되지 않았습니다.';return '이 형식의 내장 미리보기는 아직 지원하지 않습니다. 기본 앱에서 열 수 있습니다.';}
function unsupported(item,message){const node=el('div','preview-unsupported');const reason=el('span','',message);reason.id='preview-unsupported-reason';node.append(symbol(item),reason,button('기본 앱에서 열기','external','primary',()=>action(()=>api.openExternal(item.id))));recordPreviewMetadata(item,{previewStatus:'unsupported'});return node;}
function createAnnotationEditor(item,stage,img,generation,getView){
  const layer=el('div','annotation-layer');layer.id='annotation-layer';stage.append(layer);const panel=el('aside','annotation-panel hidden');panel.id='annotation-panel';panel.setAttribute('aria-label','이미지 주석 편집');
  const heading=el('div','annotation-heading');heading.append(el('strong','','이미지 주석'));const amount=el('span','','0');amount.id='annotation-count';heading.append(amount);panel.append(heading);
  const toolGroup=el('label','field-group');toolGroup.append(el('span','','도구'));const tool=document.createElement('select');tool.id='annotation-tool';tool.append(new Option('선택 · 이미지 이동','select'),new Option('메모 · 이미지에 클릭','note'),new Option('영역 · 이미지에 드래그','rect'));toolGroup.append(tool);panel.append(toolGroup);
  const instructions=el('p','annotation-instructions','메모는 클릭, 영역은 드래그로 위치를 지정합니다. 주석은 라이브러리 정보로 저장하며 이미지 파일은 수정하지 않습니다.');panel.append(instructions);
  const text=field('선택한 주석의 내용','annotation-text','textarea','','내용을 입력하세요');text.input.rows=4;text.input.maxLength=2048;text.input.disabled=true;const color=field('주석 색상','annotation-color','color','#ffd666');panel.append(text.group,color.group);
  const list=el('div','annotation-list');list.id='annotation-list';panel.append(list);const remove=button('선택한 주석 삭제','trash','quiet-button danger',()=>{if(!selectedId)return;annotations=annotations.filter(value=>value.id!==selectedId);selectedId=null;markChanged();render();});remove.id='annotation-delete-button';remove.disabled=true;panel.append(remove);
  const status=el('p','annotation-status');status.id='annotation-status';panel.append(status);const actions=el('div','annotation-actions');const saveButton=button('주석 저장','check','primary',()=>action(save));saveButton.id='annotation-save-button';saveButton.disabled=true;const resetButton=button('편집 취소',null,'quiet-button',discard);resetButton.id='annotation-reset-button';resetButton.disabled=true;actions.append(saveButton,resetButton);panel.append(actions);
  const toggle=button('주석','annotation','quiet-button',()=>{const hidden=panel.classList.toggle('hidden');toggle.setAttribute('aria-expanded',!hidden);toggle.classList.toggle('active',!hidden);if(hidden)tool.value='select';updateCursor();requestAnimationFrame(updateOverlay);});toggle.id='annotation-toggle';toggle.disabled=true;toggle.setAttribute('aria-expanded','false');
  let baseline=(item.annotations||[]).map(value=>({...value})),annotations=baseline.map(value=>({...value})),selectedId=null,dirty=false,saving=false,loaded=false,drag=null,frame=null;
  function chosen(){return annotations.find(value=>value.id===selectedId);}
  function updateCursor(){const view=getView();stage.style.cursor=!panel.classList.contains('hidden')&&tool.value!=='select'?'crosshair':view.zoom>1?'grab':'default';}
  function markChanged(){dirty=true;updateStatus();}
  function updateStatus(){amount.textContent=annotations.length;status.textContent=saving?'주석을 저장하는 중…':dirty?'저장되지 않은 편집입니다. 삭제도 주석 저장을 눌러야 반영됩니다.':'저장된 주석 '+annotations.length+'개 · 파일 원본 보존';status.classList.toggle('dirty',dirty);saveButton.disabled=saving||!dirty;resetButton.disabled=saving||!dirty;remove.disabled=saving||!chosen();text.input.disabled=saving||!chosen();color.input.disabled=saving;tool.disabled=saving;}
  function renderLayer(){
    layer.replaceChildren();for(const annotation of [...annotations,...(drag?.draft?[drag.draft]:[])]){const mark=el('button','annotation-mark '+annotation.type+(annotation.id===selectedId?' selected':''));mark.type='button';mark.dataset.annotationId=annotation.id;mark.dataset.annotationType=annotation.type;mark.style.left=(annotation.x*100)+'%';mark.style.top=(annotation.y*100)+'%';mark.style.setProperty('--annotation-color',annotation.color);mark.title=annotation.text||({rect:'영역 주석',note:'메모 주석'}[annotation.type]);mark.setAttribute('aria-label',mark.title);if(annotation.type==='rect'){mark.style.width=(annotation.width*100)+'%';mark.style.height=(annotation.height*100)+'%';if(annotation.text)mark.append(el('span','annotation-mark-label',annotation.text));}else{mark.append(el('span','annotation-note-dot',''));if(annotation.text)mark.append(el('span','annotation-mark-label',annotation.text));}mark.addEventListener('click',event=>{event.stopPropagation();if(panel.classList.contains('hidden')||saving)return;selectedId=annotation.id;tool.value='select';render();updateCursor();});layer.append(mark);}
    layer.classList.toggle('editable',!panel.classList.contains('hidden'));
  }
  function render(){
    renderLayer();list.replaceChildren();if(!annotations.length)list.append(el('p','annotation-empty','아직 주석이 없습니다.'));for(const annotation of annotations){const row=button('',null,'annotation-list-row'+(annotation.id===selectedId?' active':''),()=>{selectedId=annotation.id;render();});row.dataset.annotationSelect=annotation.id;const dot=el('span','annotation-list-dot');dot.style.background=annotation.color;row.append(dot,el('span','',({note:'메모',rect:'영역'}[annotation.type])+' · '+(annotation.text||'내용 없음')));list.append(row);}const current=chosen();text.input.value=current?.text||'';if(current)color.input.value=current.color;updateStatus();
  }
  function updateOverlay(){
    if(!loaded||generation!==previewGeneration)return;const view=getView(),width=img.offsetWidth,height=img.offsetHeight;layer.style.width=width+'px';layer.style.height=height+'px';layer.style.left=((stage.clientWidth-width)/2)+'px';layer.style.top=((stage.clientHeight-height)/2)+'px';layer.style.transform='translate('+view.panX+'px, '+view.panY+'px) rotate('+view.rotation+'deg) scale('+view.zoom+')';updateCursor();renderLayer();
  }
  function scheduleOverlay(){if(frame!==null)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=null;updateOverlay();});}
  function point(event,clamp=false){
    const view=getView(),box=stage.getBoundingClientRect(),width=img.offsetWidth,height=img.offsetHeight;if(!width||!height)return null;const dx=(event.clientX-box.left-stage.clientLeft-stage.clientWidth/2-view.panX)/view.zoom,dy=(event.clientY-box.top-stage.clientTop-stage.clientHeight/2-view.panY)/view.zoom,angle=-view.rotation*Math.PI/180;let x=(dx*Math.cos(angle)-dy*Math.sin(angle))/width+.5,y=(dx*Math.sin(angle)+dy*Math.cos(angle))/height+.5;if(!clamp&&(x<0||x>1||y<0||y>1))return null;return {x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y))};
  }
  function pointerDown(event){
    if(!loaded||saving||panel.classList.contains('hidden')||event.button!==0)return false;const mark=event.target.closest('[data-annotation-id]');if(mark&&tool.value==='select'){selectedId=mark.dataset.annotationId;render();event.preventDefault();return true;}if(tool.value==='select')return false;const start=point(event);if(!start)return true;if(annotations.length>=200){toast('한 이미지에는 최대 200개의 주석을 저장할 수 있습니다.');return true;}
    const draft={id:crypto.randomUUID(),type:tool.value,x:start.x,y:start.y,width:0,height:0,text:'',color:color.input.value};if(tool.value==='note'){annotations.push(draft);selectedId=draft.id;markChanged();render();text.input.focus();}else{drag={pointerId:event.pointerId,start,draft};stage.setPointerCapture(event.pointerId);renderLayer();}event.preventDefault();return true;
  }
  function pointerMove(event){if(!drag)return false;const next=point(event,true);if(!next)return true;drag.draft.x=Math.min(drag.start.x,next.x);drag.draft.y=Math.min(drag.start.y,next.y);drag.draft.width=Math.abs(next.x-drag.start.x);drag.draft.height=Math.abs(next.y-drag.start.y);renderLayer();event.preventDefault();return true;}
  function pointerUp(event){if(!drag)return false;const draft=drag.draft;drag=null;if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);if(event.type!=='pointercancel'&&draft.width>0&&draft.height>0){annotations.push(draft);selectedId=draft.id;markChanged();render();text.input.focus();}else renderLayer();return true;}
  async function save(){
    if(saving||!dirty)return;if(item.trashedAt)throw new Error('휴지통 자료의 주석은 편집할 수 없습니다.');saving=true;updateStatus();try{const result=await api.setAnnotations(item.id,annotations.map(value=>({...value})));baseline=(result.annotations||annotations).map(value=>({...value}));annotations=baseline.map(value=>({...value}));dirty=false;mergeMediaMetadata(item.id,result);await refresh({preserveInspector:true});if(generation===previewGeneration&&panel.isConnected){render();toast('이미지 주석을 저장했습니다.','success');}}finally{saving=false;if(panel.isConnected)updateStatus();}
  }
  function discard(){annotations=baseline.map(value=>({...value}));selectedId=null;dirty=false;drag=null;render();}
  text.input.addEventListener('input',()=>{const annotation=chosen();if(!annotation)return;annotation.text=text.input.value;markChanged();renderLayer();const label=list.querySelector('[data-annotation-select="'+annotation.id+'"]>span:last-child');if(label)label.textContent=({note:'메모',rect:'영역'}[annotation.type])+' · '+(annotation.text||'내용 없음');});color.input.addEventListener('input',()=>{const annotation=chosen();if(!annotation)return;annotation.color=color.input.value;markChanged();renderLayer();const dot=list.querySelector('[data-annotation-select="'+annotation.id+'"] .annotation-list-dot');if(dot)dot.style.background=annotation.color;});tool.addEventListener('change',()=>{renderLayer();updateCursor();});
  const resize=new ResizeObserver(scheduleOverlay);resize.observe(stage);resize.observe(img);render();const editor={panel,toggle,isDirty:()=>dirty,save,discard,updateOverlay,pointerDown,pointerMove,pointerUp,enable:()=>{loaded=true;toggle.disabled=false;scheduleOverlay();},dispose:()=>{resize.disconnect();if(frame!==null)cancelAnimationFrame(frame);}};annotationEditor=editor;previewDisposer=editor.dispose;return editor;
}
function requestPreviewExit(next){
  const editor=annotationEditor;if(!editor?.isDirty()){next();return;}const explanation=el('p','','이 이미지에 저장하지 않은 주석 편집이 있습니다. 편집을 유지하려면 취소를 누르거나 저장한 뒤 계속해 주세요.');explanation.id='annotation-exit-explanation';const saveThen=button('저장 후 계속','check','primary',async()=>{saveThen.disabled=true;try{await editor.save();$('form-dialog').close();next();}catch(error){fail(error);saveThen.disabled=false;}});saveThen.id='annotation-exit-save-button';showForm('저장하지 않은 이미지 주석',[explanation,saveThen],async()=>{editor.discard();next();},'버리고 계속');formSubmitButton().id='annotation-exit-discard-button';
}
function imagePreview(item,source,generation,psd=false){
  const viewer=el('div','image-preview-viewer'),body=el('div','image-preview-body'),stage=el('div','image-preview-stage');stage.id='image-preview-stage';stage.dataset.background='checker';const img=document.createElement('img');img.id='preview-image';img.alt=item.name;img.draggable=false;let zoom=1,rotation=0,panX=0,panY=0,pointer=null,editor=null;const toolbar=el('div','image-preview-toolbar');const amount=document.createElement('input');amount.id='image-zoom';amount.type='number';amount.min='10';amount.max='800';amount.step='10';amount.value='100';amount.title='맞춤 크기 기준 확대 비율 (%)';amount.setAttribute('aria-label','이미지 확대 비율');
  function transform(){img.style.transform='translate('+panX+'px, '+panY+'px) rotate('+rotation+'deg) scale('+zoom+')';stage.dataset.zoom=zoom;stage.dataset.rotation=rotation;stage.style.cursor=zoom>1?'grab':'default';editor?.updateOverlay();}
  function setZoom(value){zoom=Math.max(.1,Math.min(8,value));amount.value=Math.round(zoom*100);transform();}
  const minus=button('', 'minus','icon-button',()=>setZoom(zoom/1.25));minus.id='image-zoom-out';minus.title='축소';minus.setAttribute('aria-label','이미지 축소');const plus=button('', 'plus','icon-button',()=>setZoom(zoom*1.25));plus.id='image-zoom-in';plus.title='확대';plus.setAttribute('aria-label','이미지 확대');amount.addEventListener('input',()=>{const value=Number(amount.value);if(amount.value!==''&&Number.isFinite(value)&&value>0){zoom=Math.max(.1,Math.min(8,value/100));transform();}});
  const left=button('', 'rotate-left','icon-button',()=>{rotation=(rotation-90)%360;transform();});left.id='image-rotate-left';left.title='왼쪽으로 회전';left.setAttribute('aria-label',left.title);const right=button('', 'rotate-right','icon-button',()=>{rotation=(rotation+90)%360;transform();});right.id='image-rotate-right';right.title='오른쪽으로 회전';right.setAttribute('aria-label',right.title);
  const fit=button('맞춤',null,'quiet-button',()=>{zoom=1;rotation=0;panX=0;panY=0;amount.value='100';transform();});fit.id='image-fit';const background=document.createElement('select');background.id='image-background';background.setAttribute('aria-label','이미지 배경');background.append(new Option('체커 배경','checker'),new Option('밝은 배경','light'),new Option('어두운 배경','dark'));background.addEventListener('change',()=>stage.dataset.background=background.value);toolbar.append(minus,amount,el('span','zoom-percent','%'),plus,el('span','toolbar-divider'),left,right,fit,background);
  stage.addEventListener('pointerdown',event=>{if(editor?.pointerDown(event))return;if(zoom<=1||event.button!==0)return;pointer={x:event.clientX,y:event.clientY};stage.setPointerCapture(event.pointerId);stage.style.cursor='grabbing';event.preventDefault();});stage.addEventListener('pointermove',event=>{if(editor?.pointerMove(event))return;if(!pointer)return;panX+=event.clientX-pointer.x;panY+=event.clientY-pointer.y;pointer={x:event.clientX,y:event.clientY};transform();stage.style.cursor='grabbing';});const stop=event=>{if(editor?.pointerUp(event))return;pointer=null;transform();};stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);
  img.addEventListener('load',()=>{if(generation!==previewGeneration)return;editor?.enable();if(editor&&Number(viewer.dataset.imageScene||0)>0)editor.toggle.disabled=true;const patch={previewStatus:'ready'};if(!psd&&Number.isFinite(img.naturalWidth)&&img.naturalWidth>0&&Number.isFinite(img.naturalHeight)&&img.naturalHeight>0){patch.width=img.naturalWidth;patch.height=img.naturalHeight;}recordPreviewMetadata(item,patch);});img.addEventListener('error',async()=>{if(generation!==previewGeneration)return;let reason=psd?'이미지 미리보기를 만들 수 없습니다.':'이 이미지 형식을 내장 디코더가 읽을 수 없습니다. 기본 앱에서 열어 확인해 주세요.';if(psd&&api.inspectMedia){try{await api.inspectMedia(item.id);}catch(error){reason='이미지 미리보기: '+error.message;}}if(generation===previewGeneration){editor?.dispose();annotationEditor=null;viewer.replaceChildren(unsupported(item,reason));}});img.src=source;stage.append(img);body.append(stage);if(api.setAnnotations&&!item.trashedAt){editor=createAnnotationEditor(item,stage,img,generation,()=>({zoom,rotation,panX,panY}));body.append(editor.panel);toolbar.append(el('span','toolbar-divider'),editor.toggle);}viewer.addEventListener('nest-image-scene',()=>{const separate=Number(viewer.dataset.imageScene||0)>0;if(editor){editor.toggle.disabled=separate;if(separate){editor.panel.classList.add('hidden');editor.toggle.classList.remove('active');editor.toggle.setAttribute('aria-expanded','false');}const overlay=stage.querySelector('#annotation-layer');if(overlay)overlay.hidden=separate;}});viewer.append(body,toolbar);transform();return viewer;
}
async function loadFontPreview(item,source,container,generation){
  const pending=el('div','text-preview-loading');pending.append(el('span','spinner'),el('span','','폰트를 읽는 중…'));container.append(pending);
  try{const family='NestFont_'+String(item.id).replace(/[^a-zA-Z0-9_]/g,'_');const face=new FontFace(family,'url("'+source+'")');await face.load();if(generation!==previewGeneration||!container.isConnected)return;document.fonts.add(face);previewDisposer=()=>document.fonts.delete(face);
    const controls=el('div','font-preview-controls');const text=document.createElement('textarea');text.id='font-preview-text';text.rows=2;text.value='좋은 아이디어를 모으는 공간\nThe quick brown fox jumps over the lazy dog.\n0123456789 · !? @#$%';text.setAttribute('aria-label','폰트 미리보기 문장');const size=document.createElement('input');size.id='font-preview-size';size.type='number';size.min='8';size.max='240';size.step='1';size.value='48';size.setAttribute('aria-label','폰트 미리보기 크기');const range=document.createElement('input');range.id='font-preview-size-slider';range.type='range';range.min='8';range.max='240';range.step='1';range.value='48';range.setAttribute('aria-label','폰트 미리보기 크기 슬라이더');const sizing=el('div','font-preview-sizing');sizing.append(el('span','','글자 크기'),range,size,el('span','','px'));controls.append(text,sizing);
    const sample=el('div','font-preview-sample');sample.id='font-preview-sample';sample.style.fontFamily=family+', "Segoe UI", "Malgun Gothic", sans-serif';sample.style.fontSize='48px';sample.textContent=text.value;text.addEventListener('input',()=>sample.textContent=text.value);function setSize(value){const number=Number(value);if(!Number.isFinite(number)||number<=0)return;const clamped=Math.max(8,Math.min(240,number));sample.style.fontSize=clamped+'px';range.value=clamped;}size.addEventListener('input',()=>setSize(size.value));range.addEventListener('input',()=>{size.value=range.value;setSize(range.value);});container.replaceChildren(controls,sample);recordPreviewMetadata(item,{previewStatus:'ready'});
  }catch(error){if(generation===previewGeneration&&container.isConnected)container.replaceChildren(unsupported(item,'이 폰트를 내장 미리보기에서 읽을 수 없습니다: '+error.message));}
}
async function loadModelPreview(item,source,container,generation){try{const module=await import('./preview3d.js');if(generation!==previewGeneration||!container.isConnected)return;const dispose=await module.showModel(container,item,source);if(generation!==previewGeneration||!container.isConnected){dispose?.();return;}previewDisposer=dispose;recordPreviewMetadata(item,{previewStatus:'ready'});}catch(error){if(generation===previewGeneration&&container.isConnected)container.replaceChildren(unsupported(item,'3D 모델을 표시할 수 없습니다: '+error.message));}}
async function loadTextPreview(item,source,container){
  const controller=new AbortController();textPreviewController=controller;
  try{
    const response=await fetch(source,{signal:controller.signal});if(!response.ok)throw new Error('텍스트 파일을 읽을 수 없습니다.');
    const buffer=await response.arrayBuffer();if(buffer.byteLength>1024*1024)throw new Error('텍스트 미리보기는 1 MiB 이하 파일을 지원합니다.');
    if(controller.signal.aborted||state.previewId!==item.id||!container.isConnected)return;
    const text=new TextDecoder('utf-8').decode(buffer);const pre=el('pre','text-preview-content');pre.textContent=text;container.replaceChildren(pre);recordPreviewMetadata(item,{previewStatus:'ready'});
  }catch(error){if(error.name==='AbortError'||controller.signal.aborted||state.previewId!==item.id||!container.isConnected)return;container.replaceChildren(unsupported(item,error.message||'텍스트 파일을 표시할 수 없습니다.'));}
  finally{if(textPreviewController===controller)textPreviewController=null;}
}
function closePreview(force=false){if(force!==true&&annotationEditor?.isDirty()){requestPreviewExit(()=>closePreview(true));return;}disposePreview();$('preview-dialog').close();$('preview-content').replaceChildren();state.previewId=null;}
async function movePreview(direction){const index=state.items.findIndex(i=>i.id===state.previewId),position=state.pageStart+index+direction;if(position<0||position>=state.total)return;let next=state.items[index+direction];if(!next){const result=await api.queryPage(queryFilters(),{offset:position,limit:1});next=result.items[0];if(!next)return;state.pageStart=Math.floor(position/state.pageSize)*state.pageSize;await refresh({snapshot:false,preserveInspector:true});}if(next)requestPreviewExit(()=>{selectItem(next.id);openPreview(next.id,true);});}

let dialogSubmit=null;
function formSubmitButton(){return $('dialog-form').querySelector('button[type="submit"]');}
function showForm(title,nodes,submit,submitLabel='만들기'){closeContext();const submitButton=formSubmitButton();submitButton.id='dialog-submit';$('form-dialog').classList.remove('tag-manager-dialog','smart-builder-dialog','library-tools-dialog','capture-dialog','similar-dialog','integration-dialog','plugins-dialog');delete submitButton.dataset.folderAction;delete submitButton.dataset.tagGroupAction;delete submitButton.dataset.smartAction;delete submitButton.dataset.captureAction;$('dialog-title').textContent=title;$('dialog-body').replaceChildren(...nodes);submitButton.textContent=submitLabel;dialogSubmit=submit;submitButton.disabled=false;if(!$('form-dialog').open)$('form-dialog').showModal();const first=$('dialog-body').querySelector('input,select');if(first)setTimeout(()=>first.focus(),30);}
function folderDialog(){const name=field('폴더 이름','new-folder-name','text','','새 폴더');name.input.required=true;const parent=el('label','field-group');parent.append(el('span','','상위 폴더'));const select=document.createElement('select');select.id='new-folder-parent';select.append(new Option('최상위 폴더',''));state.snapshot.folders.forEach(folder=>select.append(new Option(folderLabel(folder),folder.id)));select.value=state.folderId||'';parent.append(select);showForm('새 폴더',[name.group,parent],async()=>{const folder=await api.createFolder({name:name.input.value.trim(),parentId:select.value||null});await refresh();if(folder?.id)navigate({folderId:folder.id});toast('폴더를 만들었습니다.','success');});}
function editFolderDialog(folder,focusId='folder-edit-name'){
  const name=field('폴더 이름','folder-edit-name','text',folder.name);name.input.required=true;const parent=el('label','field-group');parent.append(el('span','','상위 폴더'));const select=document.createElement('select');select.id='folder-edit-parent';select.append(new Option('최상위 폴더',''));const excluded=descendantFolderIds(folder.id);orderedFolders(state.snapshot.folders).filter(value=>!excluded.has(value.id)).forEach(value=>select.append(new Option(folderLabel(value),value.id)));select.value=folder.parentId||'';parent.append(select);
  const tags=field('자동 태그','folder-edit-autotags','text',(folder.autoTags||[]).join(', '),'쉼표로 구분');tags.group.append(el('span','field-hint','이 폴더에 분류하는 파일에 자동으로 붙일 태그입니다.'));
  showForm('폴더 설정',[name.group,parent,tags.group],async()=>{await api.updateFolder(folder.id,{name:name.input.value.trim(),parentId:select.value||null,autoTags:parseTags(tags.input.value)});await refresh();toast('폴더 설정을 저장했습니다.','success');},'저장');setTimeout(()=>$(focusId)?.focus(),40);
}
function deleteFolderDialog(folder){
  if(folder.linkedRootId){linkedFoldersDialog();return;}
  const ids=descendantFolderIds(folder.id),affected=state.snapshot.folderCounts?.[folder.id]||0;
  const explanation=el('p','','“'+folder.name+'”과 하위 폴더 '+(ids.size-1)+'개의 분류를 삭제합니다. 파일은 라이브러리에 그대로 남으며 휴지통으로 옮겨지거나 영구 삭제되지 않습니다.');explanation.id='folder-delete-explanation';const summary=el('div','management-summary','폴더 '+ids.size+'개 · 분류가 바뀌는 파일 '+affected+'개');
  showForm('폴더 분류 삭제',[explanation,summary],async()=>{await api.deleteFolder(folder.id);if(ids.has(state.folderId)){state.folderId=null;state.section='all';}ids.forEach(id=>state.collapsed.delete(id));state.advanced.includeFolders=state.advanced.includeFolders.filter(id=>!ids.has(id));state.advanced.excludeFolders=state.advanced.excludeFolders.filter(id=>!ids.has(id));await refresh();toast('폴더 분류를 삭제했습니다. 파일은 보존되었습니다.','success');},'분류 삭제');$('dialog-submit').dataset.folderAction='confirm-delete';
}
function allTagNames(){return [...new Set([...(state.snapshot.tags||[]).map(tag=>tag.name),...(state.snapshot.tagGroups||[]).flatMap(group=>group.tags||[])])].sort((a,b)=>a.localeCompare(b,'ko'));}
function tagManagerDialog(seedTag=''){
  const groupSection=el('section','tag-management-section'),heading=el('div','management-heading');heading.append(el('strong','','태그 그룹'));const add=button('새 그룹','plus','quiet-button',()=>tagGroupDialog());add.id='add-tag-group-button';heading.append(add);groupSection.append(heading);
  const groups=el('div','tag-group-management-list');groups.id='tag-group-management-list';
  for(const group of state.snapshot.tagGroups||[]){const row=el('div','managed-group');row.dataset.tagGroupId=group.id;const label=el('div','managed-group-label'),title=el('strong','');const dot=el('i','tag-group-dot');dot.style.backgroundColor=group.color||'#9688c6';title.append(dot,document.createTextNode(group.name));label.append(title,el('small','',(group.tags||[]).join(', ')||'태그 없음'));const actions=el('div','managed-group-actions');const edit=button('편집',null,'quiet-button',()=>tagGroupDialog(group));edit.dataset.tagGroupAction='edit';const remove=button('삭제',null,'quiet-button',()=>deleteTagGroupDialog(group));remove.dataset.tagGroupAction='delete';actions.append(edit,remove);row.append(label,actions);groups.append(row);}
  if(!groups.childElementCount)groups.append(el('p','management-empty','그룹을 만들어 관련 태그를 함께 묶어 보세요.'));groupSection.append(groups);
  const tagSection=el('section','tag-management-section'),tagHeading=el('div','management-heading');tagHeading.append(el('strong','','태그 이름과 분류'));tagSection.append(tagHeading);
  const mode=el('label','field-group');mode.append(el('span','','작업'));const select=document.createElement('select');select.id='tag-management-action';select.append(new Option('태그 이름 바꾸기','rename'),new Option('여러 태그를 하나로 합치기','merge'),new Option('파일에서 태그 분류 제거','remove'));mode.append(select);tagSection.append(mode);
  const sources=field('현재 태그','tag-management-source','text',seedTag,'쉼표로 구분');sources.input.required=true;tagSection.append(sources.group);
  const target=field('새 태그 이름','tag-management-target','text','','새 이름');target.input.required=true;tagSection.append(target.group);
  const hint=el('p','management-action-hint','');hint.id='tag-management-explanation';tagSection.append(hint);
  const catalog=el('div','management-tag-catalog');catalog.id='tag-management-catalog';for(const tag of allTagNames()){const chip=button(tag,null,'tag-chip',()=>{sources.input.value=select.value==='rename'?tag:[...new Set([...parseTags(sources.input.value),tag])].join(', ');sources.input.focus();});chip.dataset.managementTag=tag;catalog.append(chip);}if(!catalog.childElementCount)catalog.append(el('span','group-empty','아직 태그가 없습니다. 파일 정보에서 태그를 붙여 보세요.'));tagSection.append(catalog);
  function updateMode(){const removing=select.value==='remove';sources.group.firstElementChild.textContent={rename:'현재 태그 · 하나만 입력',merge:'합칠 태그 · 쉼표로 구분',remove:'분류에서 제거할 태그 · 쉼표로 구분'}[select.value];target.group.classList.toggle('hidden',removing);target.input.disabled=removing;hint.textContent={rename:'파일에 붙은 태그와 그룹에 등록된 이름을 함께 바꿉니다.',merge:'입력한 태그를 대상 태그 하나로 통합합니다. 파일은 그대로 유지됩니다.',remove:'선택한 태그의 파일 분류와 그룹 등록만 제거합니다. 파일은 라이브러리에 그대로 남습니다.'}[select.value];}
  select.addEventListener('change',updateMode);updateMode();
  showForm('태그와 그룹 관리',[groupSection,tagSection],async()=>{const names=parseTags(sources.input.value),newName=target.input.value.trim();if(!names.length)throw new Error('변경할 태그를 입력해 주세요.');if(select.value==='rename'){if(names.length!==1)throw new Error('이름을 바꿀 태그 하나만 입력해 주세요.');if(!newName)throw new Error('새 태그 이름을 입력해 주세요.');await api.renameTag(names[0],newName);if(state.tag===names[0])state.tag=newName;}else if(select.value==='merge'){if(!newName)throw new Error('합쳐서 사용할 태그 이름을 입력해 주세요.');await api.mergeTags(names,newName);if(names.includes(state.tag))state.tag=newName;}else{await api.removeTags(names);if(names.includes(state.tag))state.tag=null;}await refresh();toast('태그 분류를 변경했습니다.','success');},'태그 변경 적용');$('form-dialog').classList.add('tag-manager-dialog');
}
function tagGroupDialog(group=null){
  const name=field('그룹 이름','tag-group-name','text',group?.name||'','예: 프로젝트');name.input.required=true;const tags=field('이 그룹에 포함할 태그','tag-group-tags','text',(group?.tags||[]).join(', '),'쉼표로 구분');tags.group.append(el('span','field-hint','그룹 등록은 파일의 태그 분류를 변경하지 않습니다.'));
  const color=field('그룹 색상','tag-group-color','color',group?.color||'#9688c6');
  showForm(group?'태그 그룹 편집':'새 태그 그룹',[name.group,tags.group,color.group],async()=>{const patch={name:name.input.value.trim(),tags:parseTags(tags.input.value),color:color.input.value};if(group)await api.updateTagGroup(group.id,patch);else await api.createTagGroup(patch);await refresh();toast('태그 그룹을 저장했습니다.','success');},'저장');
}
function deleteTagGroupDialog(group){const description=el('p','','“'+group.name+'” 그룹만 삭제합니다. 파일과 파일에 붙은 태그는 그대로 유지됩니다.');description.id='tag-group-delete-explanation';showForm('태그 그룹 삭제',[description],async()=>{await api.deleteTagGroup(group.id);await refresh();toast('태그 그룹을 삭제했습니다.','success');},'그룹 삭제');$('dialog-submit').dataset.tagGroupAction='confirm-delete';}
const smartFields={name:'파일 이름',tags:'태그',kind:'파일 종류',ext:'확장자',rating:'별점',size:'파일 크기',addedAt:'추가한 날짜',modifiedAt:'수정한 날짜',width:'가로 해상도',height:'세로 해상도',aspect:'가로 ÷ 세로 비율',color:'대표 색상',folders:'폴더 소속'};
const smartOpLabels={equals:'같음',eq:'같음',contains:'포함',notContains:'제외',startsWith:'시작',endsWith:'끝',notEquals:'다름',gte:'이상',lte:'이하',gt:'초과',lt:'미만',any:'하나 이상 포함',all:'모두 포함',in:'하나와 같음',near:'가까운 색'};
function smartOperators(fieldName){if(['rating','size','width','height','aspect'].includes(fieldName))return ['gte','lte','equals','gt','lt'];if(['addedAt','modifiedAt'].includes(fieldName))return ['gte','lte','equals'];if(fieldName==='color')return ['near','equals'];if(fieldName==='tags')return ['contains','notContains','any','all'];if(fieldName==='folders')return ['contains','notContains','any','all'];if(fieldName==='name')return ['contains','equals','notContains','startsWith','endsWith'];if(fieldName==='ext')return ['equals','notEquals'];return ['equals','notEquals'];}
let smartNodeSequence=0;
function smartLeaf(fieldName='name',value='',op=null){return {type:'leaf',id:++smartNodeSequence,field:fieldName,op:op||smartOperators(fieldName)[0],value,unit:'B',tolerance:64};}
function smartGroup(match='all',children=[]){return {type:'group',id:++smartNodeSequence,match,children,allowEmpty:false};}
function readRuleModel(rule){
  if(rule?.all||rule?.any){const match=rule.all?'all':'any',children=(rule[match]||[]).map(readRuleModel);const group=smartGroup(match,children);group.allowEmpty=!children.length;return group;}
  if(rule&&Object.hasOwn(rule,'not'))return smartGroup('not',[readRuleModel(rule.not)]);
  if(rule?.match&&Array.isArray(rule.conditions))return smartGroup(rule.match,rule.conditions.map(readRuleModel));
  if(rule?.field){const model=smartLeaf(rule.field,Array.isArray(rule.value)?[...rule.value]:rule.value,rule.op==='eq'&&!['rating','size','width','height','aspect'].includes(rule.field)?'equals':rule.op);if(['addedAt','modifiedAt'].includes(rule.field))model.value=dateInput(rule.value);if(rule.field==='color'&&typeof rule.value==='object'){model.value=rule.value.color;model.tolerance=rule.value.tolerance??64;}return model;}
  return smartGroup('all',[]);
}
function serializeRuleModel(model){
  if(model.type==='group'){const children=model.children.map(serializeRuleModel).filter(Boolean);if(!children.length)return model.allowEmpty?{[model.match==='not'?'all':model.match]:[]}:null;if(model.match==='not')return {not:children.length===1?children[0]:{all:children}};return {[model.match]:children};}
  if(model.value===''||model.value===null||model.value===undefined||(Array.isArray(model.value)&&!model.value.length))return null;
  let value=model.value;const fieldName=model.field;
  if(['rating','size','width','height','aspect'].includes(fieldName)){value=Number(value);if(!Number.isFinite(value)||value<0)throw new Error('조건의 숫자는 0 이상으로 입력해 주세요.');if(fieldName==='rating'&&(!Number.isInteger(value)||value>5))throw new Error('별점은 0부터 5까지의 정수로 입력해 주세요.');if(fieldName==='size')value=Math.round(value*({B:1,KB:1024,MB:1024**2,GB:1024**3}[model.unit]||1));}
  else if(['addedAt','modifiedAt'].includes(fieldName)){if(model.op==='equals')return {all:[{field:fieldName,op:'gte',value:dateBoundary(value)},{field:fieldName,op:'lte',value:dateBoundary(value,true)}]};value=dateBoundary(value,model.op==='lte');}
  else if(fieldName==='tags'&&['any','all'].includes(model.op))value=Array.isArray(value)?value:parseTags(value);
  else if(fieldName==='folders'&&['any','all'].includes(model.op))value=Array.isArray(value)?value:[value];
  else if(fieldName==='color'&&model.op==='near'){const tolerance=Number(model.tolerance);if(!Number.isFinite(tolerance)||tolerance<0||tolerance>442)throw new Error('색상 허용 차이는 0부터 442 사이로 입력해 주세요.');value={color:value,tolerance};}
  else if(typeof value==='string')value=value.trim();
  if(value===''||(Array.isArray(value)&&!value.length))return null;return {field:fieldName,op:model.op,value};
}
function smartDescendants(id){const ids=new Set([id]);let changed=true;while(changed){changed=false;state.snapshot.smartFolders.forEach(folder=>{if(ids.has(folder.parentId)&&!ids.has(folder.id)){ids.add(folder.id);changed=true;}});}return ids;}
function openSmartContext(event,folder){event.preventDefault();event.stopPropagation();const menu=$('context-menu');menu.replaceChildren(el('div','menu-title',folder.name));const edit=button('스마트 폴더 편집','settings','',()=>{closeContext();smartDialog(folder);});edit.id='smart-context-edit';const remove=button('스마트 폴더 분류 삭제','trash','danger',()=>{closeContext();deleteSmartDialog(folder);});remove.id='smart-context-delete';menu.append(edit,remove);positionContext(event);}
function deleteSmartDialog(folder){const ids=smartDescendants(folder.id);const explanation=el('p','','“'+folder.name+'”과 하위 스마트 폴더 '+(ids.size-1)+'개를 삭제합니다. 저장한 검색 조건만 제거되며 파일과 일반 폴더·태그는 그대로 유지됩니다.');explanation.id='smart-delete-explanation';showForm('스마트 폴더 분류 삭제',[explanation],async()=>{await api.deleteSmartFolder(folder.id);if(ids.has(state.smartFolderId)){state.smartFolderId=null;state.section='all';}await refresh();toast('스마트 폴더 분류를 삭제했습니다.','success');},'분류 삭제');$('dialog-submit').dataset.smartAction='confirm-delete';}
function smartDialog(existing=null){
  // The new-folder button passes a MouseEvent; editing passes a saved folder.
  if(!existing?.id)existing=null;smartNodeSequence=0;
  const name=field('스마트 폴더 이름','new-smart-name','text',existing?.name||'','예: 높은 별점의 이미지');name.input.required=true;
  const parent=el('label','field-group');parent.append(el('span','','부모 스마트 폴더'));const parentSelect=document.createElement('select');parentSelect.id='smart-parent';parentSelect.append(new Option('부모 없음',''));const excluded=existing?smartDescendants(existing.id):new Set();state.snapshot.smartFolders.filter(folder=>!excluded.has(folder.id)).forEach(folder=>parentSelect.append(new Option(folder.name,folder.id)));parentSelect.value=existing?.parentId||'';parent.append(parentSelect,el('span','field-hint','부모의 조건을 모두 이어받고 아래 조건을 추가합니다.'));
  let root=existing?readRuleModel(existing.rules):smartGroup('all',[smartLeaf('kind','','equals'),smartLeaf('tags','','contains'),smartLeaf('name','','contains'),smartLeaf('rating','','gte')]);if(root.type!=='group')root=smartGroup('all',[root]);const builder=el('div','smart-rule-builder');builder.id='smart-rule-builder';
  function renderBuilder(){const aliases=new Set();builder.replaceChildren(renderGroup(root,null,0,aliases));}
  function removeModel(parentModel,model){parentModel.children=parentModel.children.filter(child=>child!==model);renderBuilder();}
  function renderGroup(group,parentModel,depth,aliases){
    const node=el('section','smart-rule-group');node.dataset.smartGroup=group.id;const header=el('div','smart-group-header');const match=document.createElement('select');match.dataset.groupMatch='';match.id=depth===0?'new-smart-match':'smart-group-'+group.id+'-match';match.append(new Option('모든 조건 일치 · AND','all'),new Option('하나 이상 일치 · OR','any'),new Option('조건에 해당하지 않음 · NOT','not'));match.value=group.match;match.addEventListener('change',()=>{group.match=match.value;renderBuilder();});header.append(match);
    const add=button('조건','plus','quiet-button',()=>{group.allowEmpty=false;group.children.push(smartLeaf());renderBuilder();});add.dataset.smartAction='add-condition';if(depth===0)add.id='smart-add-condition';header.append(add);
    if(depth<4){const addGroup=button('그룹','layers','quiet-button',()=>{group.allowEmpty=false;group.children.push(smartGroup('all',[smartLeaf()]));renderBuilder();});addGroup.dataset.smartAction='add-group';if(depth===0)addGroup.id='smart-add-group';header.append(addGroup);}
    if(parentModel){const remove=button('', 'close','icon-button',()=>removeModel(parentModel,group));remove.title='조건 그룹 제거';remove.dataset.smartAction='remove-group';header.append(remove);}node.append(header);
    if(group.match==='not')node.append(el('p','smart-group-hint','아래 조건을 모두 만족하는 파일을 제외합니다.'));if(group.allowEmpty&&!group.children.length)node.append(el('p','smart-group-hint',group.match==='any'?'현재 이 그룹은 어떤 파일도 포함하지 않습니다.':'현재 이 그룹은 모든 파일을 포함합니다.'));
    const children=el('div','smart-group-children');group.children.forEach(child=>children.append(child.type==='group'?renderGroup(child,group,depth+1,aliases):renderLeaf(child,group,aliases)));if(!group.children.length&&!group.allowEmpty)children.append(el('div','smart-no-conditions','조건을 추가해 주세요.'));node.append(children);return node;
  }
  function renderLeaf(model,parentModel,aliases){
    const row=el('div','smart-rule-row');row.dataset.smartCondition=model.id;row.dataset.ruleKind=model.field;
    const fieldSelect=document.createElement('select');fieldSelect.dataset.ruleField='';fieldSelect.id='smart-rule-'+model.id+'-field';Object.entries(smartFields).forEach(([value,label])=>fieldSelect.append(new Option(label,value)));fieldSelect.value=model.field;fieldSelect.addEventListener('change',()=>{model.field=fieldSelect.value;model.op=smartOperators(model.field)[0];model.value=model.field==='color'?'#9688c6':'';model.unit='MB';model.tolerance=64;renderBuilder();});
    const op=document.createElement('select');op.dataset.ruleOp='';op.id='smart-rule-'+model.id+'-op';smartOperators(model.field).forEach(value=>op.append(new Option(['addedAt','modifiedAt'].includes(model.field)?({gte:'이 날짜 이후',lte:'이 날짜 이전',equals:'이 날짜에 추가/수정'}[value]):smartOpLabels[value]||value,value)));op.value=model.op;if(!op.value){model.op=smartOperators(model.field)[0];op.value=model.op;}op.addEventListener('change',()=>{model.op=op.value;if(model.field==='folders'&&['any','all'].includes(model.op)&&!Array.isArray(model.value))model.value=model.value?[model.value]:[];if(model.field==='folders'&&!['any','all'].includes(model.op)&&Array.isArray(model.value))model.value=model.value[0]||'';renderBuilder();});row.append(fieldSelect,op);
    const valueBox=el('div','smart-rule-value-box');let input;
    if(model.field==='kind'){input=document.createElement('select');input.append(new Option('종류 선택',''));Object.entries(kindNames).forEach(([value,label])=>input.append(new Option(label,value)));}
    else if(model.field==='folders'){input=document.createElement('select');input.multiple=['any','all'].includes(model.op);if(!input.multiple)input.append(new Option('폴더 선택',''));state.snapshot.folders.forEach(folder=>{const option=new Option(folderLabel(folder),folder.id);option.selected=Array.isArray(model.value)?model.value.includes(folder.id):model.value===folder.id;input.append(option);});}
    else{input=document.createElement('input');input.type=['addedAt','modifiedAt'].includes(model.field)?'date':model.field==='color'?'color':['rating','size','width','height','aspect'].includes(model.field)?'number':'text';if(input.type==='number'){input.min='0';input.step=['rating','width','height'].includes(model.field)?'1':'any';if(model.field==='rating')input.max='5';}input.placeholder={name:'예: logo',tags:['any','all'].includes(model.op)?'태그 여러 개 · 쉼표 구분':'태그 하나',ext:'예: png',size:'파일 크기',width:'px',height:'px',aspect:'예: 1.78'}[model.field]||'';}
    input.dataset.ruleValue='';input.id='smart-rule-'+model.id+'-value';const alias={kind:'new-smart-kind',tags:'new-smart-tags',name:'new-smart-search',rating:'new-smart-rating'}[model.field];if(alias&&!aliases.has(alias)){input.id=alias;aliases.add(alias);}if(model.field!=='folders')input.value=Array.isArray(model.value)?model.value.join(', '):(model.value??'');
    const updateValue=()=>{model.value=input.multiple?[...input.selectedOptions].map(option=>option.value):input.value;};input.addEventListener('input',updateValue);input.addEventListener('change',updateValue);valueBox.append(input);
    if(model.field==='size'){const unit=document.createElement('select');unit.dataset.ruleUnit='';unit.id='smart-rule-'+model.id+'-unit';['B','KB','MB','GB'].forEach(value=>unit.append(new Option(value,value)));unit.value=model.unit;unit.addEventListener('change',()=>model.unit=unit.value);valueBox.append(unit);}
    if(model.field==='color'&&model.op==='near'){const tolerance=document.createElement('input');tolerance.type='number';tolerance.min='0';tolerance.max='442';tolerance.step='1';tolerance.value=model.tolerance;tolerance.dataset.ruleTolerance='';tolerance.title='색상 허용 차이 · 0은 같은 색';tolerance.addEventListener('input',()=>model.tolerance=tolerance.value);valueBox.append(tolerance);}
    row.append(valueBox);const remove=button('', 'close','icon-button',()=>removeModel(parentModel,model));remove.dataset.smartAction='remove-condition';remove.title='조건 제거';row.append(remove);return row;
  }
  renderBuilder();showForm(existing?'스마트 폴더 편집':'새 스마트 폴더',[el('p','','조건에 맞는 파일을 자동으로 모읍니다. 비어 있는 조건은 저장하지 않습니다. 날짜는 한국 시간의 하루 단위입니다.'),name.group,parent,builder],async()=>{
    let rules=serializeRuleModel(root);if(!rules){if(!parentSelect.value)throw new Error('조건을 하나 이상 추가하거나 부모 스마트 폴더를 선택해 주세요.');rules={all:[]};}
    const patch={name:name.input.value.trim(),rules,parentId:parentSelect.value||null};const folder=existing?await api.updateSmartFolder(existing.id,patch):await api.createSmartFolder(patch);await refresh();if(folder?.id)navigate({smartFolderId:folder.id});toast('스마트 폴더를 '+(existing?'저장':'생성')+'했습니다.','success');
  },existing?'저장':'만들기');$('form-dialog').classList.add('smart-builder-dialog');
}
async function showInfo(){try{const info=await api.info();const path=el('div','path-display',info.root||'');showForm('독립 라이브러리',[el('p','','폴더 연결은 원본을 복사하지 않고 자동 반영합니다. 파일 가져오기·웹 수집은 앱에 저장합니다. 연결된 이미지의 태그·별점·메모는 지원하는 원본에 기록합니다.'),path,el('p','','Nest Library '+(info.version||'')+' · '+state.snapshot.itemCount+'개 파일')],async()=>{},'확인');}catch(error){fail(error);}}
let backupBusy=false;
function enableBackupActions(){document.querySelectorAll('#backup-list [data-backup-restore]').forEach(button=>button.disabled=backupBusy||button.closest('.backup-row').classList.contains('invalid'));}
function libraryToolsDialog(){
  const linked=button('원본 폴더 연결 관리','link','quiet-button',()=>linkedFoldersDialog());linked.id='linked-folders-button';
  const theme=el('label','field-group');theme.append(el('span','','화면 테마'));const select=document.createElement('select');select.id='theme-select';select.append(new Option('다크','dark'),new Option('라이트','light'));select.value=state.theme;select.addEventListener('change',()=>setTheme(select.value));theme.append(select);
  const section=el('section','backup-section');const heading=el('div','management-heading');heading.append(el('strong','','독립 라이브러리 백업'));const create=button('백업 만들기','plus','primary',async()=>{if(backupBusy)return;backupBusy=true;enableBackupActions();create.disabled=true;create.textContent='백업을 만드는 중…';try{const summary=await api.createBackup();toast((summary.itemCount||0)+'개 자료의 백업을 만들었습니다.','success');await populateBackups(list);}catch(error){fail(error);}finally{backupBusy=false;enableBackupActions();if(create.isConnected){create.disabled=false;create.textContent='백업 만들기';}}});create.id='create-backup-button';create.disabled=backupBusy;heading.append(create);const list=el('div','backup-list');list.id='backup-list';section.append(heading,el('p','','앱에 저장한 파일과 관리 정보를 백업합니다. 연결된 원본 사진은 포함되지 않으므로 원본 폴더를 별도로 백업해 주세요. 복구한 폴더 연결은 확인 후 다시 활성화합니다.'),list);
  showForm('라이브러리 관리',[theme,linked,section],async()=>{},'닫기');$('form-dialog').classList.add('library-tools-dialog');populateBackups(list);
}
async function linkedFoldersDialog(){
  const status=await api.linkedFolderStatus(),list=el('div','linked-folders-list');list.id='linked-folders-list';
  for(const root of status.roots){const row=el('div','linked-folder-entry');row.dataset.linkedRootId=root.id;
    row.append(el('strong','',root.path),el('span','',({ready:'연결됨 · 자동 확인',scanning:'파일 확인 중',offline:'연결 끊김',error:'폴더 확인 필요',paused:'연결 중지'}[root.status]||root.status)));
    if(root.error)row.append(el('small','metadata-error',root.error));
    const actions=el('div','linked-folder-actions');const relink=button('폴더 다시 연결',null,'quiet-button',async()=>{await api.relinkFolder(root.id);await refresh();await linkedFoldersDialog();});relink.dataset.linkedAction='relink';
    const remove=button('연결 해제',null,'quiet-button',()=>showForm('원본 폴더 연결 해제',[el('p','','이 폴더의 앱 목록·태그·저장된 임베딩을 제거합니다. 원본 파일과 원본에 기록된 메타데이터는 유지합니다.')],async()=>{await api.disconnectFolder(root.id);state.selected.clear();state.folderId=null;await refresh();},'연결 해제'));remove.dataset.linkedAction='disconnect';actions.append(relink,remove);row.append(actions);list.append(row);
  }
  if(!status.roots.length)list.append(el('p','','연결된 원본 폴더가 없습니다. 왼쪽의 폴더 연결로 추가하세요.'));
  const scan=button('지금 다시 확인',null,'quiet-button',async()=>{scan.disabled=true;try{await api.scanLinkedFolders();await refresh({preserveInspector:true});await linkedFoldersDialog();}finally{scan.disabled=false;}});scan.id='scan-linked-folders';
  showForm('원본 폴더 연결 관리',[el('p','','원본을 복사하지 않고 하위 폴더까지 자동으로 확인합니다. 태그·별점·메모는 지원하는 원본 이미지에 기록합니다.'),list,scan],async()=>{},'닫기');
}
async function populateBackups(container){container.replaceChildren(el('div','backup-loading',''));const pending=container.firstElementChild;pending.append(el('span','spinner'),el('span','','백업 무결성을 확인하는 중…'));try{const backups=await api.listBackups();if(!container.isConnected)return;container.replaceChildren();if(!backups.length){container.append(el('p','management-empty','아직 백업이 없습니다. 백업 만들기로 현재 자료를 보관해 보세요.'));return;}for(const backup of backups){const row=el('div','backup-row'+(backup.valid?'':' invalid'));row.dataset.backupId=backup.id;const information=el('div','backup-information');information.append(el('strong','',dateFull(backup.createdAt)),el('small','',(backup.itemCount||0)+'개 자료 · '+(backup.fileCount||0)+'개 파일 · '+bytes(backup.totalBytes||0)));if(!backup.valid)information.append(el('span','backup-error',backup.error||'손상되었거나 무결성을 확인할 수 없는 백업입니다.'));const restore=button(backup.valid?'복구':'손상됨','restore','quiet-button',()=>restoreBackupDialog(backup));restore.dataset.backupRestore='';restore.disabled=!backup.valid||backupBusy;row.append(information,restore);container.append(row);}}catch(error){if(container.isConnected)container.replaceChildren(el('p','backup-error',error.message||'백업 목록을 읽을 수 없습니다.'));}}
function restoreBackupDialog(backup){const explanation=el('p','','이 백업을 별도의 새 라이브러리로 복구해 활성화합니다. 현재 라이브러리와 원본 파일은 그대로 보존됩니다. 앱을 다시 열어도 복구한 라이브러리를 사용합니다.');explanation.id='backup-restore-explanation';const summary=el('div','management-summary',dateFull(backup.createdAt)+' · '+(backup.itemCount||0)+'개 자료');showForm('백업에서 새 라이브러리 복구',[explanation,summary],async()=>{if(backupBusy)throw new Error('현재 진행 중인 백업 작업이 끝난 뒤 복구해 주세요.');backupBusy=true;clearTimeout(settingTimer);const confirm=formSubmitButton();confirm.textContent='새 라이브러리를 복구하는 중…';try{const result=await api.restoreBackup(backup.id);closePreview(true);state.selected.clear();state.folderId=null;state.smartFolderId=null;state.tag=null;state.section='all';state.search='';state.kind='';state.ext='';state.minRating='';$('search-input').value='';$('filter-kind').value='';$('filter-ext').value='';$('filter-rating').value='';resetAdvanced();state.items=[];state.itemMap.clear();state.resultIndex.clear();state.focusId=null;state.anchor=null;state.pageStart=0;state.snapshot={items:[],folders:[],smartFolders:[],tagGroups:[],settings:{},...await api.catalog()};applyLibrarySettings(state.snapshot.settings);await refresh({snapshot:false,showLoading:true,resetPage:true});const info=await api.info();$('library-path').textContent=info.root||result.root||'';$('library-path').title=$('library-path').textContent;toast((result.itemCount||0)+'개 자료를 별도의 새 라이브러리로 복구했습니다.','success');}finally{backupBusy=false;}},'새 라이브러리로 복구');formSubmitButton().id='confirm-restore-button';}
function setTheme(theme,persist=true){state.theme=theme==='light'?'light':'dark';document.documentElement.dataset.theme=state.theme;const select=$('theme-select');if(select)select.value=state.theme;if(persist)saveSettings();}
function applyLibrarySettings(settings={}){state.layout=settings.layout||'grid';state.sort=settings.sort==='manual'?'addedAt':settings.sort||'addedAt';state.order=settings.sort==='manual'?'desc':settings.order||'desc';const size=Math.max(110,Math.min(300,Number(settings.thumbnailSize)||190));$('thumbnail-size').value=size;document.documentElement.style.setProperty('--card-size',size+'px');$('sort-select').value=state.sort+':'+state.order;const show=settings.inspectorVisible!==false;$('app-shell').classList.toggle('inspector-hidden',!show);$('inspector').classList.toggle('hidden',!show);$('inspector-toggle').setAttribute('aria-pressed',show);setTheme(settings.theme||'dark',false);setLayout(state.layout,false);}

let settingTimer;
function saveSettings(){clearTimeout(settingTimer);settingTimer=setTimeout(()=>action(()=>api.setSettings({layout:state.layout,thumbnailSize:Number($('thumbnail-size').value),sort:state.sort,order:state.order,theme:state.theme,inspectorVisible:!$('app-shell').classList.contains('inspector-hidden')})),250);}
function setLayout(layout,persist=true){state.layout=['grid','waterfall','list'].includes(layout)?layout:'grid';document.querySelectorAll('[data-layout]').forEach(button=>{const active=button.dataset.layout===state.layout;button.classList.toggle('active',active);button.setAttribute('aria-pressed',active);});renderItems();if(persist)saveSettings();}
function toggleInspector(visible){const show=visible??$('app-shell').classList.contains('inspector-hidden');$('app-shell').classList.toggle('inspector-hidden',!show);$('inspector').classList.toggle('hidden',!show);$('inspector-toggle').setAttribute('aria-pressed',show);saveSettings();}
function resetFilters(){state.kind='';state.ext='';state.minRating='';$('filter-kind').value='';$('filter-ext').value='';$('filter-rating').value='';resetAdvanced();refresh({snapshot:false});}
let searchTimer,filterTimer;
function bindEvents(){
  $('import-button').addEventListener('click',()=>importFiles());$('empty-import-button').addEventListener('click',()=>importFiles());$('add-folder-button').addEventListener('click',folderDialog);$('add-smart-button').addEventListener('click',smartDialog);$('manage-tags-button').addEventListener('click',()=>tagManagerDialog());$('clear-tag-button').addEventListener('click',()=>{state.tag=null;refresh({snapshot:false});});$('library-info-button').addEventListener('click',showInfo);$('library-tools-button').addEventListener('click',libraryToolsDialog);$('page-prev').addEventListener('click',()=>changePage(-1));$('page-next').addEventListener('click',()=>changePage(1));
  $('capture-button').addEventListener('click',captureDialog);$('paste-button').addEventListener('click',pasteClipboard);$('import-folder-button').addEventListener('click',importFolder);$('similar-button').addEventListener('click',similarDialog);$('integration-button').addEventListener('click',integrationDialog);$('undo-button').addEventListener('click',()=>changeHistory(false));$('redo-button').addEventListener('click',()=>changeHistory(true));$('plugins-button').addEventListener('click',pluginsDialog);
  $('search-input').addEventListener('input',event=>{state.search=event.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>refresh({snapshot:false}),180);});
  $('filter-button').addEventListener('click',()=>{const hidden=$('filter-panel').classList.toggle('hidden');$('filter-button').setAttribute('aria-expanded',!hidden);});
  $('filter-kind').addEventListener('change',event=>{state.kind=event.target.value;refresh({snapshot:false});});$('filter-rating').addEventListener('change',event=>{state.minRating=event.target.value;refresh({snapshot:false});});$('filter-ext').addEventListener('input',event=>{state.ext=event.target.value.trim();clearTimeout(filterTimer);filterTimer=setTimeout(()=>refresh({snapshot:false}),220);});$('reset-filters').addEventListener('click',resetFilters);
  function updateAdvanced(){readAdvancedInputs();clearTimeout(filterTimer);filterTimer=setTimeout(()=>refresh({snapshot:false}),220);}
  $('advanced-filters').querySelectorAll('input,select').forEach(input=>{input.addEventListener('input',updateAdvanced);input.addEventListener('change',updateAdvanced);});
  $('sort-select').addEventListener('change',event=>{[state.sort,state.order]=event.target.value.split(':');refresh({snapshot:false});saveSettings();});document.querySelectorAll('[data-layout]').forEach(button=>button.addEventListener('click',()=>setLayout(button.dataset.layout)));
  $('thumbnail-size').addEventListener('input',event=>{document.documentElement.style.setProperty('--card-size',event.target.value+'px');saveSettings();});$('inspector-toggle').addEventListener('click',()=>toggleInspector());$('inspector-close').addEventListener('click',()=>toggleInspector(false));
  $('export-button').addEventListener('click',()=>action(async()=>{const result=await api.exportMetadata();if(result)toast('메타데이터를 내보냈습니다.','success');}));
  $('content-area').addEventListener('click',event=>{if(event.target===event.currentTarget||event.target===$('items-grid')){state.selected.clear();state.dirty.clear();updateSelectionDisplay();renderStatus();renderInspector();}});
  nestMarquee.attach($('content-area'),{grid:$('items-grid'),getRects:()=>virtualLayout?virtualLayout.positions:Array.from($('items-grid').querySelectorAll('.item-card'),node=>{const r=node.getBoundingClientRect(),g=$('items-grid').getBoundingClientRect();return {id:node.dataset.itemId,x:r.left-g.left,y:r.top-g.top,width:r.width,height:r.height};}),getSelection:()=>state.selected,context:()=>state.generation+':'+state.pageStart+':'+state.layout,blocked:()=>state.loading||!!document.querySelector('dialog[open]'),setSelection:(ids,live)=>{state.selected=ids;state.dirty.clear();updateSelectionDisplay();renderStatus();if(!live)renderInspector();},onComplete:()=>{const id=state.items.findLast(item=>state.selected.has(item.id))?.id;if(id){state.focusId=id;state.anchor=id;state.anchorIndex=state.pageStart+state.items.findIndex(i=>i.id===id);}renderInspector();}});
  nestCaptureQueue.attach(api);
  document.addEventListener('click',closeContext);window.addEventListener('resize',closeContext);
  $('dialog-close').addEventListener('click',()=>$('form-dialog').close());$('dialog-cancel').addEventListener('click',()=>$('form-dialog').close());$('dialog-form').addEventListener('submit',async event=>{event.preventDefault();if(!dialogSubmit)return;const submit=formSubmitButton(),label=submit.textContent;submit.disabled=true;try{await dialogSubmit();$('form-dialog').close();}catch(error){fail(error);}finally{submit.disabled=false;submit.textContent=label;}});
  $('preview-close').addEventListener('click',closePreview);$('preview-open').addEventListener('click',()=>state.previewId&&action(()=>api.openExternal(state.previewId)));$('preview-prev').addEventListener('click',()=>movePreview(-1));$('preview-next').addEventListener('click',()=>movePreview(1));$('preview-dialog').addEventListener('cancel',event=>{event.preventDefault();closePreview();});
  let dragDepth=0;document.addEventListener('dragover',event=>{event.preventDefault();if(event.dataTransfer?.types.includes('Files'))event.dataTransfer.dropEffect='copy';});document.addEventListener('dragenter',event=>{if(!event.dataTransfer?.types.includes('Files'))return;event.preventDefault();dragDepth++;$('drop-overlay').classList.remove('hidden');});document.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('drop-overlay').classList.add('hidden');});document.addEventListener('drop',event=>{event.preventDefault();dragDepth=0;$('drop-overlay').classList.add('hidden');if(event.dataTransfer?.files.length)importFiles([...event.dataTransfer.files]);});
  document.addEventListener('keydown',keyboard);
  window.addEventListener('beforeunload',()=>{disposePreview();clearTimeout(backgroundRefreshTimer);if(typeof unsubscribeChanged==='function')unsubscribeChanged();if(typeof unsubscribeCommand==='function')unsubscribeCommand();});
}

function keyboard(event){
  const editing=['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='f'){event.preventDefault();$('search-input').focus();$('search-input').select();return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&!editing){event.preventDefault();changeHistory(event.shiftKey);return;}
  if($('form-dialog').open)return;
  if($('preview-dialog').open){if(event.key==='ArrowLeft'){event.preventDefault();movePreview(-1);}if(event.key==='ArrowRight'){event.preventDefault();movePreview(1);}if(event.code==='Space'&&!editing&&document.activeElement?.tagName!=='VIDEO'&&document.activeElement?.tagName!=='AUDIO'){event.preventDefault();closePreview();}return;}
  if(editing)return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){event.preventDefault();selectAllItems();return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='i'){event.preventDefault();importFiles();return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='v'&&!document.querySelector('dialog[open]')){event.preventDefault();pasteClipboard();return;}
  if(event.key==='Escape'){state.selected.clear();closeContext();updateSelectionDisplay();renderStatus();renderInspector();return;}
  if(event.key==='Delete'&&state.selected.size){event.preventDefault();if(state.section==='trash')action(()=>permanentDeleteDialog());else modifyTrash(false);return;}
  if((event.code==='Space'||event.key==='Enter')&&state.selected.size===1){event.preventDefault();openPreview([...state.selected][0]);return;}
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&state.items.length){event.preventDefault();let index=state.items.findIndex(i=>i.id===state.focusId);if(index<0)index=0;let delta=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;if(!delta){const card=$('items-grid').firstElementChild;const columns=state.layout==='list'?1:Math.max(1,Math.floor($('items-grid').clientWidth/((card?.offsetWidth||190)+16)));delta=(event.key==='ArrowUp'?-1:1)*columns;}const item=state.items[Math.max(0,Math.min(state.items.length-1,index+delta))];selectItem(item.id,event);if(!event.shiftKey)state.anchor=item.id;$('card-'+item.id)?.scrollIntoView({block:'nearest'});}
}

async function initialize(){
  hydrateIcons();
  if(!api){$('items-grid').append(el('div','no-api','라이브러리 연결을 사용할 수 없습니다. 프로젝트의 실행 명령으로 데스크톱 앱을 열어 주세요.'));return;}
  bindEvents();loading(true);
  try{
    state.snapshot={items:[],folders:[],smartFolders:[],tagGroups:[],settings:{},...await api.catalog()};applyLibrarySettings(state.snapshot.settings);
    const info=await api.info();$('library-path').textContent=info.root||'';$('library-path').title=info.root||'';
    await refresh({snapshot:false});setLayout(state.layout,false);if(api.onChanged)unsubscribeChanged=api.onChanged(onLibraryChanged);if(api.onCommand)unsubscribeCommand=api.onCommand(dispatchCommand);
  }catch(error){fail(error);loading(false);}
}
window.nestAIHooks=Object.freeze({selection:()=>[...state.selected],preview:id=>openPreview(id)});
initialize();

$('content-area').addEventListener('scroll',scheduleVirtual,{passive:true});
new ResizeObserver(()=>{if(state.items.length>80)renderItems();}).observe($('content-area'));
window.nestScaleInfo=()=>({total:state.total,offset:state.pageStart,loaded:state.items.length,cached:state.itemMap.size,domCards:document.querySelectorAll('.item-card').length,selected:state.selected.size});

const analysisStatusNode=el('span','analysis-status');analysisStatusNode.id='analysis-status';analysisStatusNode.setAttribute('aria-live','polite');$('status-count').parentElement.append(analysisStatusNode);
const pauseAnalysisButton=button('분석 일시정지',null,'quiet-button',async()=>{const status=await api.analysisStatus();await api.pauseAnalysis(!status.paused);await updateAnalysisStatus();});pauseAnalysisButton.id='analysis-pause';pauseAnalysisButton.hidden=true;analysisStatusNode.after(pauseAnalysisButton);
async function updateAnalysisStatus(){try{const status=await api.analysisStatus(),busy=status.active||status.queued;analysisStatusNode.textContent=busy?(status.paused?'분석 일시정지 · ':'백그라운드 분석 · ')+status.completed+' 완료 / '+status.total+(status.failed?' · '+status.failed+' 실패':''):status.failed?'분석 완료 · '+status.failed+'개 분석 불가':'';pauseAnalysisButton.hidden=!busy;pauseAnalysisButton.textContent=status.paused?'분석 재개':'분석 일시정지';}catch{}}
const analysisPoll=setInterval(updateAnalysisStatus,1500);window.addEventListener('beforeunload',()=>clearInterval(analysisPoll));updateAnalysisStatus();
