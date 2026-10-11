'use strict';
const {SORT_FIELDS,searchTokens,text,tagList,idList,numericValue,rating,normalizedDate,normalizedColor}=require('./legacy-store.cjs');
function compile(library,filters){
 if(!filters||typeof filters!=='object'||Array.isArray(filters))throw new Error('Filters must be an object.');library._assertWritable();library.refresh();
 const params=[],clauses=[],bind=v=>{params.push(v);return '?';},join=(parts,mode='all')=>parts.length?'('+parts.join(mode==='any'?' OR ':' AND ')+')':mode==='any'?'0':'1';
 const hasTag=tag=>`a.id IN (SELECT item FROM asset_tags WHERE tag=${bind(tag.toLowerCase())})`;
 const hasFolder=(id,recursive=true)=>{const ids=recursive?[...library._folderSubtree(id)]:[library._folder(id).id];return `EXISTS(SELECT 1 FROM asset_folders f WHERE f.item=a.id AND f.folder IN (${ids.map(bind).join(',')}))`;};
 const colorMatch=(hex,tolerance)=>{const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return 'EXISTS(SELECT 1 FROM asset_colors c WHERE c.item=a.id AND '+rgb.map((v,i)=>`(c.${'rgb'[i]}-${bind(v)})*(c.${'rgb'[i]}-${bind(v)})`).join('+')+'<='+bind(tolerance*tolerance)+')';};
 const ruleSQL=rule=>{
  if(rule.all)return join(rule.all.map(ruleSQL));if(rule.any)return join(rule.any.map(ruleSQL),'any');if(rule.not)return '(NOT '+ruleSQL(rule.not)+')';
  const {field,op}=rule,v=typeof rule.value==='string'?rule.value.toLowerCase():rule.value,neg=op==='notContains'||op==='notEquals';
  if(field==='tags'){const result=Array.isArray(v)?join(v.map(hasTag),op==='any'?'any':'all'):hasTag(v);return neg?'(NOT '+result+')':result;}
  if(field==='folders'){if(op==='equals')return `((SELECT count(*) FROM asset_folders f WHERE f.item=a.id)=${bind(v.length)} AND `+join(v.map(id=>hasFolder(id,false)))+')';const result=Array.isArray(v)?join(v.map(id=>hasFolder(id,rule.recursive)),op==='any'?'any':'all'):hasFolder(v,rule.recursive);return neg?'(NOT '+result+')':result;}
  if(field==='color'){const result=colorMatch(typeof v==='object'?v.color:v,op==='near'?(v.tolerance??64):0);return op==='notEquals'?'(NOT '+result+')':result;}
  const actual=field==='aspect'?'(a.width*1.0/NULLIF(a.height,0))':'a.'+field;
  if(['addedAt','modifiedAt'].includes(field)){const d=normalizedDate(rule.value);if(op==='equals')return `${actual} BETWEEN ${bind(d.start)} AND ${bind(d.end)}`;return actual+({gte:'>=',lte:'<=',gt:'>',lt:'<'}[op])+bind(['gte','lt'].includes(op)?d.start:d.end);}
  if(['size','rating','width','height','duration','aspect'].includes(field))return `coalesce(${actual}${({equals:'=',eq:'=',gte:'>=',lte:'<=',gt:'>',lt:'<'})[op]}${bind(v)},0)`;
  if(op==='in')return actual+' IN ('+v.map(x=>bind(x.toLowerCase().replace(/^\./,''))).join(',')+')';const value=field==='ext'?v.replace(/^\./,''):v;
  if(op==='contains'||op==='notContains')return `instr(${actual},${bind(value)})${op==='notContains'?'=0':'>0'}`;
  if(op==='startsWith')return `substr(${actual},1,${bind([...value].length)})=${bind(value)}`;if(op==='endsWith')return `substr(${actual},-${bind([...value].length)})=${bind(value)}`;
  return actual+(neg?'<>':'=')+bind(value);
 };
 clauses.push(filters.trash==='all'?'1':filters.trash===true||filters.trash==='only'?'a.trashedAt IS NOT NULL':'a.trashedAt IS NULL');
 const tokens=filters.search?searchTokens(filters.search):[],indexed=tokens.filter(t=>!t.exclude&&[...t.term].length>=3);
 if(indexed.length){const match=indexed.map(t=>'"'+t.term.replaceAll('"','""')+'"').join(' AND ');clauses.push('a.id IN (SELECT id FROM asset_search WHERE asset_search MATCH '+bind(match)+')');}
 for(const token of tokens){const found=`(instr(a.name,${bind(token.term)})>0 OR instr(a.notes,${bind(token.term)})>0 OR instr(a.url,${bind(token.term)})>0 OR EXISTS(SELECT 1 FROM asset_tags t WHERE t.item=a.id AND instr(t.tag,${bind(token.term)})>0))`;clauses.push(token.exclude?'NOT '+found:found);}
 if(filters.folderId)clauses.push(hasFolder(filters.folderId));if(filters.tag)clauses.push(hasTag(text(filters.tag,'Tag filter',128)));if(filters.kind)clauses.push('a.kind='+bind(filters.kind));if(filters.ext)clauses.push('a.ext='+bind(String(filters.ext).toLowerCase().replace(/^\./,'')));
 const minimumRating=filters.minRating??filters.rating;if(minimumRating!==undefined&&minimumRating!==null&&minimumRating!==''){rating(minimumRating);clauses.push('a.rating>='+bind(minimumRating));}
 if(filters.unfiled)clauses.push('NOT EXISTS(SELECT 1 FROM asset_folders f WHERE f.item=a.id)');if(filters.untagged)clauses.push('NOT EXISTS(SELECT 1 FROM asset_tags t WHERE t.item=a.id)');
 for(const [after,before,field]of [['addedAfter','addedBefore','addedAt'],['modifiedAfter','modifiedBefore','modifiedAt']]){const min=filters[after]===undefined||filters[after]===''?null:normalizedDate(filters[after]).start,max=filters[before]===undefined||filters[before]===''?null:normalizedDate(filters[before]).end;if(min!==null&&max!==null&&min>max)throw new Error('Date range minimum exceeds maximum.');if(min!==null)clauses.push('a.'+field+'>='+bind(min));if(max!==null)clauses.push('a.'+field+'<='+bind(max));}
 for(const [lower,upper,field]of [[filters.minSize,filters.maxSize,'a.size'],[filters.minWidth,filters.maxWidth,'a.width'],[filters.minHeight,filters.maxHeight,'a.height'],[filters.minAspect??filters.minRatio,filters.maxAspect??filters.maxRatio,'(a.width*1.0/NULLIF(a.height,0))'],[filters.minDuration,filters.maxDuration,'a.duration']]){const min=lower===undefined||lower===''?null:numericValue(lower,'Range minimum'),max=upper===undefined||upper===''?null:numericValue(upper,'Range maximum');if(min!==null&&max!==null&&min>max)throw new Error('Range minimum exceeds maximum.');if(min!==null)clauses.push(field+'>='+bind(min));if(max!==null)clauses.push(field+'<='+bind(max));}
 const modes=[filters.tagsMatch??'all',filters.excludeTagsMatch??'any',filters.foldersMatch??'all',filters.excludeFoldersMatch??'any'];if(modes.some(m=>!['all','any'].includes(m)))throw new Error('Include/exclude matching must be all or any.');if(filters.foldersRecursive!==undefined&&typeof filters.foldersRecursive!=='boolean')throw new Error('Folder recursion must be boolean.');
 for(const [values,mode,matcher,exclude]of [[tagList(filters.includeTags??[]),modes[0],hasTag,false],[tagList(filters.excludeTags??[]),modes[1],hasTag,true],[idList(filters.includeFolders??[]),modes[2],id=>hasFolder(id,filters.foldersRecursive??true),false],[idList(filters.excludeFolders??[]),modes[3],id=>hasFolder(id,filters.foldersRecursive??true),true]])if(values.length){const group=join(values.map(matcher),mode);clauses.push(exclude?'NOT '+group:group);}
 const tolerance=numericValue(filters.colorTolerance??64,'Color tolerance',442);if(filters.color)clauses.push(colorMatch(normalizedColor(filters.color),tolerance));
 if(filters.smartFolderId){let folder=library._smartFolder(filters.smartFolderId);while(folder){clauses.push('('+ruleSQL(folder.rules)+')');folder=folder.parentId===null?null:library._smartFolder(folder.parentId);}}
 const sort=filters.sortBy??filters.sort??library.meta.settings.sortBy,direction=filters.sortDirection??filters.order??library.meta.settings.sortDirection;if(!SORT_FIELDS.includes(sort)||!['asc','desc'].includes(direction))throw new Error('Invalid sort choice.');
 let order;if(sort==='manual'){order=`coalesce((SELECT position FROM manual_orders m WHERE m.folder='${String(filters.folderId||'').replaceAll("'","''")}' AND m.item=a.id),9007199254740991),a.addedAt DESC,a.id`;}
 else order='a.'+(sort==='name'?'nameSort':sort)+' '+direction+',a.id';return {where:clauses.join(' AND '),params,order};
}
module.exports={compile};
