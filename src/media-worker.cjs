'use strict';
const {parentPort}=require('node:worker_threads'),fs=require('node:fs'),path=require('node:path');
const sharp=require('sharp'),exifr=require('exifr');sharp.concurrency(1);sharp.cache({memory:16,files:0,items:16});
const {Library,assertSafePath}=require('./store.cjs'),{decodePSD}=require('./media.cjs');
const {SPECIAL,isImageItem,MAX_IMAGE_PIXELS,MAX_IMAGE_BYTES}=require('./image-formats.cjs');
const {renderProfessional,listPSDLayers,dimensions}=require('./professional-images.cjs');
const libraries=new Map();
function library(root){assertSafePath(root);let lib=libraries.get(root);if(!lib){if(libraries.size>=2){const [key,old]=libraries.entries().next().value;old.close();libraries.delete(key);}lib=new Library(root);libraries.set(root,lib);}lib.refresh();return lib;}
async function prepared(item,file,root,edge){
 if(item.size>MAX_IMAGE_BYTES)throw Error('이미지 처리 파일 크기 제한: 512 MiB');
 if(SPECIAL.includes(item.ext))return renderProfessional(item,file,{libraryRoot:root,edge});
 const image=sharp(file,{limitInputPixels:MAX_IMAGE_PIXELS,failOn:'error'}),metadata=await image.metadata();dimensions(metadata.width,metadata.height);const swap=metadata.orientation>=5&&metadata.orientation<=8;
 return {width:swap?metadata.height:metadata.width,height:swap?metadata.width:metadata.height,depth:metadata.bitsPerSample||8,colorSpace:metadata.space||'sRGB',decoder:'Sharp 0.35.5',png:await image.rotate().resize(edge,edge,{fit:'inside',withoutEnlargement:true}).png().toBuffer(),previewNote:'원본 보존 · 화면용 축소 미리보기'};
}
async function inspect(item,file,root){
 if(item.ext==='wav')return {...require('./media.cjs').inspectMedia(item,file,null),analysisStatus:'ready',mediaError:null};
 if(!isImageItem(item))return {};
 const info=await prepared(item,file,root,1024),source=sharp(info.png,{limitInputPixels:MAX_IMAGE_PIXELS});
 const bitmap=await source.clone().resize(32,32,{fit:'fill'}).ensureAlpha().raw().toBuffer(),hashPixels=await source.clone().resize(9,8,{fit:'fill'}).ensureAlpha().raw().toBuffer();
 const histogram=new Map();let alpha=false;for(let i=0;i<bitmap.length;i+=4){if(bitmap[i+3]<255)alpha=true;if(alpha&&bitmap[i+3]<64)continue;const hex=[0,1,2].map(c=>Math.min(255,Math.round(bitmap[i+c]/32)*32).toString(16).padStart(2,'0')).join('');histogram.set(hex,(histogram.get(hex)||0)+1);}
 const colors=[...histogram].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([hex])=>'#'+hex),gray=i=>hashPixels[i]*.299+hashPixels[i+1]*.587+hashPixels[i+2]*.114;let hash=0n;for(let y=0;y<8;y++)for(let x=0;x<8;x++)hash=(hash<<1n)|(gray((y*9+x)*4)>gray((y*9+x+1)*4)?1n:0n);
 const result={width:info.width,height:info.height,colors,dominantColor:colors[0]||null,hasAlpha:alpha,perceptualHash:hash.toString(16).padStart(16,'0'),previewStatus:'ready',analysisStatus:'ready',mediaError:null,imageInfo:{decoder:info.decoder,depth:info.depth,colorSpace:info.colorSpace,previewNote:info.previewNote||'',format:item.ext.toUpperCase()}};
 if(item.ext==='sketch'&&info.pages?.length)result.pageCount=info.pages.length;
 try{const raw=await exifr.parse(file,['Make','Model','LensModel','ISO','FNumber','ExposureTime','DateTimeOriginal','Orientation','ColorSpace']);if(raw)result.exif=Object.fromEntries(Object.entries(raw).filter(([,v])=>typeof v==='string'||typeof v==='number'||v instanceof Date).map(([k,v])=>[k,v instanceof Date?v.toISOString():v]));}catch{}
 return result;
}

async function execute(action,value){
 const lib=library(value.root);
 if(action==='connectFolder')return require('./linked-folders.cjs').connect(lib,value.source);
 if(action==='syncLinkedFolders'){try{return await require('./linked-folders.cjs').sync(lib,value.options);}finally{await require('./file-metadata.cjs').close();}}
 if(action==='retryFileMetadata'){try{return await require('./linked-folders.cjs').retryMetadata(lib,value.ids);}finally{await require('./file-metadata.cjs').close();}}
 if(action==='relinkFolder')return require('./linked-folders.cjs').relink(lib,value.id,value.source);
 if(action==='disconnectFolder')return require('./linked-folders.cjs').disconnect(lib,value.id,value.dbFile);
 if(action==='permanentlyDelete')return require('./permanent-delete.cjs').permanentlyDelete(lib,value.ids,{dbFile:value.dbFile,recover:value.recover});
 if(action==='vectorSearch'){
  assertSafePath(value.dbFile);const {DatabaseSync}=require('node:sqlite'),{dot}=require('./ai.cjs'),db=new DatabaseSync(value.dbFile,{readOnly:true,allowExtension:false});
  try{db.prepare('ATTACH DATABASE ? AS assets_store').run(lib.manifest);const rows=db.prepare('SELECT e.item,e.signature,e.image,e.document,a.data,a.aiSignature FROM embeddings e JOIN assets_store.assets a ON a.id=e.item WHERE e.library=? AND e.model=? AND a.trashedAt IS NULL').iterate(value.libraryId,value.modelKey),results=[];let indexed=0,stale=0;
   for(const row of rows){if(row.item===value.itemId)continue;if(row.signature!==row.aiSignature){stale++;continue;}indexed++;const imageScore=value.mode!=='text'?dot(value.vector,row.image):null,textScore=value.mode!=='image'?dot(value.vector,row.document):null;if(imageScore===null&&textScore===null)continue;const score=Math.max(imageScore??-Infinity,textScore??-Infinity);if(results.length===value.limit&&score<=results.at(-1).score)continue;results.push({item:JSON.parse(row.data),score,matched:imageScore!==null&&(textScore===null||imageScore>=textScore)?'image':'text'});results.sort((a,b)=>b.score-a.score);if(results.length>value.limit)results.pop();}
   return {results,indexed,stale,mode:value.mode,model:'google/embeddinggemma-2'};
  }finally{db.close();}
 }
 if(action==='queryPage')return lib.queryPage(value.filters,value.page);if(action==='queryIds')return lib.queryIds(value.filters,value.range);if(action==='catalog')return lib.catalog();
 if(action==='import')return lib.importFiles(value.paths,value.options);if(action==='importFolder'){try{return require('./folder-import.cjs').importFolder(lib,value.source);}catch(error){if(!error.partialResult)throw error;const result=error.partialResult;result.skipped.push({path:value.source,reason:error.message});return result;}}
 if(['updateSelection','bulkTrash','setFolderItemOrder'].includes(action)){const before=lib._undo.at(-1),result=action==='bulkTrash'?lib.bulkTrash(value.ids,value.trashed):action==='setFolderItemOrder'?lib.setFolderItemOrder(value.folderId,value.ids):lib.updateSelection(value.ids,value.patch,value.options),after=lib._undo.at(-1);return {...result,history:after&&after!==before?after.toString('base64'):null};}
 if(action==='applyHistory')return lib.applyAssetHistory(Buffer.from(value.history,'base64'),value.direction);
 if(action==='similar'){const items=lib.query({trash:false});return require('./capture.cjs').similarImages(items,value.options);}
 const item=lib.getItem(value.itemId),file=lib.resolveItemFile(item.id);if(action==='inspect')return inspect(item,file,lib.root);
 if(action==='thumbnail'||action==='aiImage'){const edge=action==='aiImage'?1024:640,info=await prepared(item,file,lib.root,edge);if(info.png.length>8*1024*1024)throw Error('이미지 변환 결과가 8 MiB를 초과합니다.');return info.png;}
 if(action==='previewPSD'||action==='previewImage'){if(!SPECIAL.includes(item.ext)&&value.scene)throw Error('이 이미지에는 레이어가 없습니다.');const render=async edge=>SPECIAL.includes(item.ext)?(await renderProfessional(item,file,{libraryRoot:lib.root,edge,scene:value.scene||0})).png:(await prepared(item,file,lib.root,edge)).png;try{const png=await render(4096);if(png.length<=32*1024*1024)return png;}catch(e){if(!['ENOBUFS','ERR_CHILD_PROCESS_STDIO_MAXBUFFER'].includes(e.code))throw e;}return render(2048);}
 if(action==='imageDetails'){const metadata=await inspect(item,file,lib.root);let layers=[],warning='';if(['psd','psb'].includes(item.ext))try{layers=listPSDLayers(item,file,{libraryRoot:lib.root});}catch(e){warning=e.message;}let pages=[];if(item.ext==='sketch')pages=require('./image-zip.cjs').sketchDocument(file).pages;return {metadata,layers,pages,warning};}

 throw new Error('Unknown background action');
}
parentPort.on('message',async message=>{try{parentPort.postMessage({id:message.id,result:await execute(message.action,message.payload)});}catch(error){parentPort.postMessage({id:message.id,error:String(error.message).slice(0,2048),...(error.partialResult?{partialResult:error.partialResult}:{})});}});
