'use strict';
const fs = require('node:fs');
const zlib = require('node:zlib');
const exifr = require('exifr');
const psd = require('ag-psd');
// Decode RGBA data without installing a global canvas or using Eagle DLLs.
psd.initializeCanvas(() => { throw new Error('Canvas output is disabled'); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
function crc32(bytes) { let crc=0xffffffff; for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0; }
function pngChunk(type, data) { const name=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc32(Buffer.concat([name,data])),data.length+8);return out; }
function encodePNG({width,height,data}) {
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>20e6||data.length!==width*height*4)throw new Error('Unsupported bitmap dimensions');
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  const rows=Buffer.alloc(height*(width*4+1));for(let y=0;y<height;y++)Buffer.from(data.buffer,data.byteOffset+y*width*4,width*4).copy(rows,y*(width*4+1)+1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('IDAT',zlib.deflateSync(rows)),pngChunk('IEND',Buffer.alloc(0))]);
}
function decodePSD(file) {
  if(fs.statSync(file).size>200*1024*1024)throw new Error('PSD preview limit: 200 MiB');
  const document=psd.readPsd(fs.readFileSync(file),{useRawData:true,useRawThumbnail:true,skipLayerImageData:true,totalMemoryLimit:256*1024*1024});
  if(document.width*document.height>20e6||document.bitsPerChannel!==8)throw new Error('PSD preview supports 8-bit RGB images up to 20 megapixels');
  const pixels=psd.getCompositeImageData(document);if(!pixels)throw new Error('PSD has no composite bitmap');
  return {png:encodePNG(pixels),width:document.width,height:document.height};
}
function analyzeBitmap(image) {
  const original=image.getSize(),small=image.resize({width:32,height:32,quality:'good'}),bitmap=small.toBitmap();
  const histogram=new Map();let hasAlpha=false;
  for(let offset=0;offset<bitmap.length;offset+=4){const alpha=bitmap[offset+3];if(alpha<255)hasAlpha=true;if(alpha<64)continue;
    // Electron's Windows bitmap is BGRA. Quantization reduces noise from antialiasing.
    const r=Math.round(bitmap[offset+2]/32)*32,g=Math.round(bitmap[offset+1]/32)*32,b=Math.round(bitmap[offset]/32)*32;
    const key=[r,g,b].map(x=>Math.min(255,x).toString(16).padStart(2,'0')).join('');histogram.set(key,(histogram.get(key)||0)+1);
  }
  const colors=[...histogram].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([hex])=>'#'+hex);
  const hashPixels=image.resize({width:9,height:8}).toBitmap();let hash=0n;
  const gray=offset=>hashPixels[offset]*.114+hashPixels[offset+1]*.587+hashPixels[offset+2]*.299;
  for(let y=0;y<8;y++)for(let x=0;x<8;x++)hash=(hash<<1n)|(gray((y*9+x)*4)>gray((y*9+x+1)*4)?1n:0n);
  return {...original,colors,dominantColor:colors[0]||null,hasAlpha,perceptualHash:hash.toString(16).padStart(16,'0')};
}
async function inspectMedia(item,file,nativeImage) {
  let image,metadata={};
  if(item.size>200*1024*1024 || (item.width&&item.height&&item.width*item.height>20e6))throw new Error('내장 이미지 분석은 200 MiB / 20 MP 이하를 지원합니다.');
  if(item.ext==='psd'){const decoded=decodePSD(file);image=nativeImage.createFromBuffer(decoded.png);metadata.width=decoded.width;metadata.height=decoded.height;}
  else if(item.kind==='image')image=nativeImage.createFromPath(file);
  if(image&&!image.isEmpty())Object.assign(metadata,analyzeBitmap(image),{previewStatus:'ready'});
  if(['jpg','jpeg','png','tif','tiff','heic'].includes(item.ext)) {
    try{const raw=await exifr.parse(file,['Make','Model','LensModel','ISO','FNumber','ExposureTime','DateTimeOriginal','Orientation','ColorSpace']);if(raw)metadata.exif=Object.fromEntries(Object.entries(raw).filter(([,value])=>typeof value==='string'||typeof value==='number'||value instanceof Date).map(([key,value])=>[key,value instanceof Date?value.toISOString():value]));}catch{}
  }
  if(item.ext==='wav'&&fs.statSync(file).size>=44){const h=Buffer.alloc(44),fd=fs.openSync(file,'r');try{fs.readSync(fd,h,0,44,0);}finally{fs.closeSync(fd);}if(h.toString('ascii',0,4)==='RIFF'&&h.toString('ascii',8,12)==='WAVE'&&h.toString('ascii',36,40)==='data'){const rate=h.readUInt32LE(28);if(rate)metadata.duration=h.readUInt32LE(40)/rate;}}
  return metadata;
}
module.exports={decodePSD,inspectMedia,analyzeBitmap,encodePNG};
