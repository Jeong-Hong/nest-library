'use strict';
const crypto = require('node:crypto');
const SUPPORTED = new Set(['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff']);
const fingerprint = item => crypto.createHash('sha256').update(JSON.stringify([item.tags, item.rating, item.notes])).digest('hex');
let instance;
function tool() {
  if (!instance) {
    const { ExifTool } = require('exiftool-vendored');
    instance = new ExifTool({ maxProcs: 1, taskTimeoutMillis: 30000, spawnTimeoutMillis: 20000, useMWG: false });
  }
  return instance;
}
async function read(file) {
  const tags = await tool().readRaw(file, { readArgs: ['-G1', '-n', '-XMP-dc:Subject', '-XMP-xmp:Rating', '-XMP-dc:Description', '-IPTC:Keywords', '-IPTC:Caption-Abstract', '-Orientation', '-ProfileID', '-ImageDataHash', '-api', 'requesttags=imagedatahash', '-api', 'imagehashtype=SHA256'] });
  if (tags.errors?.length) throw Error(tags.errors.join('; '));
  const keywords = tags['XMP-dc:Subject'] ?? tags['IPTC:Keywords'] ?? [];
  return { tags: (Array.isArray(keywords) ? keywords : [keywords]).map(String), rating: Math.max(0, Math.min(5, Number(tags['XMP-xmp:Rating']) || 0)), notes: String(tags['XMP-dc:Description'] ?? tags['IPTC:Caption-Abstract'] ?? ''), imageHash: tags['File:ImageDataHash'] || tags['Composite:ImageDataHash'] || tags.ImageDataHash || null, orientation: tags['IFD0:Orientation']||1, profile:tags['ICC-header:ProfileID']||'' };
}
async function writeCopy(file, destination, item) {
  const tags = { 'XMP-dc:Subject': item.tags.length ? item.tags : null, 'XMP-xmp:Rating': item.rating, 'XMP-dc:Description': item.notes || null };
  if (['jpg', 'jpeg', 'tif', 'tiff'].includes(item.ext)) Object.assign(tags, { 'IPTC:Keywords': item.tags.length && item.tags.every(tag=>Buffer.byteLength(tag,'utf8')<=64) ? item.tags : null, 'IPTC:Caption-Abstract': item.notes && Buffer.byteLength(item.notes,'utf8')<=2000 ? item.notes : null, 'IPTC:CodedCharacterSet': 'UTF8' });
  const result = await tool().write(file, tags, { writeArgs: ['-o', destination], ignoreMinorErrors: false });
  if (result.created !== 1 || result.warnings?.length) throw Error(result.warnings?.join('; ') || '원본 메타데이터 임시 저장에 실패했습니다.');
}
async function close() { const previous = instance; instance = null; if (previous) await previous.end(); }
module.exports = { SUPPORTED, fingerprint, read, writeCopy, close };
