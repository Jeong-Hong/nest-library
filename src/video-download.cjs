'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { MAX_FILE_SIZE } = require('./store.cjs');

const videoTypes = new Map([
  ['video/mp4', 'mp4'], ['application/mp4', 'mp4'], ['video/x-m4v', 'mp4'], ['video/quicktime', 'mov'],
  ['video/webm', 'webm'], ['video/x-matroska', 'mkv'],
  ['video/x-msvideo', 'avi'], ['video/avi', 'avi']
]);
const videoExtensions = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi']);
const unsupported = 'MP4·WebM·MOV·MKV·AVI 영상 파일의 직접 주소가 필요합니다.';

function videoExtension(header, hint) {
  const signature = header.toString('latin1', 0, 12);
  if (signature.startsWith('RIFF') && signature.slice(8) === 'AVI ') return 'avi';
  if (header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    // EBML's DocType element identifies WebM and Matroska.
    if (header.includes(Buffer.from('4282847765626d', 'hex'))) return 'webm';
    if (header.includes(Buffer.from('4282886d6174726f736b61', 'hex'))) return 'mkv';
  }
  if (signature.slice(4, 8) === 'ftyp' && header.length >= 16) {
    const brand = signature.slice(8, 12);
    if (brand === 'qt  ') return 'mov';
    const boxSize = header.readUInt32BE(0);
    if (boxSize >= 16 && !/^(avi[fs]|hei[cfmsx]|mif1|msf1|M4[ABP] |f4a )$/.test(brand)) {
      const compatible = header.toString('latin1', 16, Math.min(boxSize, header.length)).match(/.{4}/g) || [];
      const mp4 = /^(isom|iso[1-9]|mp4[12v]|avc1|av01|dash|M4V[ HP]|MSNV|hvc1|hev1|cmf[cv]|f4v )$/;
      if (mp4.test(brand) || compatible.some(value => mp4.test(value))) return 'mp4';
    }
  }
  if (hint === 'mov' && /^(moov|mdat|wide|free|skip)$/.test(signature.slice(4, 8)) && header.length >= 16) return 'mov';
  throw new Error(unsupported);
}

async function downloadVideo(url, directory, { signal, checkedURL, directOnly = false }) {
  if (/\.(?:m3u8?|mpd)$/i.test(new URL(url).pathname)) throw new Error(unsupported);
  const idle = new AbortController();
  const timer = setTimeout(() => idle.abort(new Error('30초 동안 영상 데이터를 받지 못했습니다.')), 30000);
  const downloadSignal = signal ? AbortSignal.any([idle.signal, signal]) : idle.signal;
  let response;
  try {
    response = await fetch(url, { signal: downloadSignal, redirect: directOnly ? 'error' : 'follow', headers: { 'Accept-Encoding': 'identity' } });
    timer.refresh();
    if (!response.ok) throw new Error('영상 다운로드 HTTP ' + response.status);
    const finalURL = new URL(checkedURL(response.url));
    const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (mime?.includes('mpegurl') || mime === 'application/dash+xml' || /\.(?:m3u8?|mpd)$/i.test(finalURL.pathname)) throw new Error(unsupported);
    if (mime === 'text/html') throw new Error('웹 페이지가 열렸습니다. 영상 파일의 직접 주소나 공개 X 게시물 링크를 입력해 주세요.');
    if (mime && !videoTypes.has(mime) && !['application/octet-stream', 'binary/octet-stream', 'application/x-matroska'].includes(mime)) throw new Error(unsupported);
    if (response.status !== 200 || response.headers.has('content-range') || !response.body) throw new Error('전체 영상 파일을 받지 못했습니다.');
    const length = Number(response.headers.get('content-length'));
    if (length > MAX_FILE_SIZE) throw new Error('영상 파일은 최대 2 GiB까지 저장할 수 있습니다.');

    const urlExt = path.extname(finalURL.pathname).slice(1).toLowerCase();
    const hint = videoTypes.get(mime) || (videoExtensions.has(urlExt) ? urlExt : '');
    const prefix = Buffer.alloc(4096);
    let size = 0, ext;
    const inspect = new Transform({
      transform(chunk, _encoding, callback) {
        timer.refresh();
        if (size + chunk.length > MAX_FILE_SIZE) return callback(new Error('영상 파일은 최대 2 GiB까지 저장할 수 있습니다.'));
        if (size < prefix.length) chunk.copy(prefix, size, 0, Math.min(chunk.length, prefix.length - size));
        size += chunk.length;
        try {
          if (!ext && size >= prefix.length) ext = videoExtension(prefix, hint);
          callback(null, chunk);
        } catch (error) { callback(error); }
      },
      flush(callback) {
        try {
          if (length && !response.headers.has('content-encoding') && size !== length) throw new Error('전체 영상 파일을 받지 못했습니다.');
          ext ||= videoExtension(prefix.subarray(0, size), hint);
          callback();
        } catch (error) { callback(error); }
      }
    });
    const partial = path.join(directory, 'download.part');
    await pipeline(response.body, inspect, fs.createWriteStream(partial, { flags: 'wx' }), { signal: downloadSignal });
    const file = path.join(directory, 'original.' + ext);
    await fs.promises.rename(partial, file);
    const basename = path.basename(finalURL.pathname);
    let title = basename;
    try { title = decodeURIComponent(basename); } catch {}
    return { file, title: (title || finalURL.hostname).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 255) };
  } catch (error) {
    if (downloadSignal.aborted) throw downloadSignal.reason;
    if (error.cause?.code === 'UND_ERR_SOCKET' || error.message === 'terminated') throw new Error('영상 전송이 중간에 끊겼습니다. 다시 시도해 주세요.');
    throw error;
  } finally {
    clearTimeout(timer);
    await response?.body?.cancel().catch(() => {});
  }
}

module.exports = { downloadVideo };
