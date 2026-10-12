'use strict';
const RAW=['arw','cr2','cr3','nef','nrw','orf','raf','rw2','dng','pef','srw','sr2','srf','mos','kdc','dcr'];
const SPECIAL=['psd','psb','heic','heif','tif','tiff','ai','eps','sketch',...RAW];
const RASTER=['png','jpg','jpeg','webp','avif','bmp','ico'];
const IMAGE_EXTENSIONS=[...new Set([...SPECIAL,...RASTER,'gif','svg'])];
const isImageItem=item=>!!item&&(item.kind==='image'||SPECIAL.includes(item.ext));
const convertedPreview=item=>!!item&&(SPECIAL.includes(item.ext)||RASTER.includes(item.ext));
module.exports={RAW,SPECIAL,RASTER,IMAGE_EXTENSIONS,isImageItem,convertedPreview,MAX_IMAGE_PIXELS:150e6,MAX_IMAGE_BYTES:512*1024*1024,MAX_SIDE:30000};
