'use strict';

const IMAGE_LIMIT = 20 * 1024 * 1024, TEXT_LIMIT = 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp'];

function textCapture(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('클립보드에 이미지나 텍스트가 없습니다.');
  if (Buffer.byteLength(text, 'utf8') > TEXT_LIMIT) throw new Error('클립보드 텍스트 제한: 1 MiB');
  try { const url = new URL(text.trim()); if (['http:', 'https:'].includes(url.protocol)) return { mode: 'bookmark', url: url.href }; } catch {}
  return { mode: 'text', text };
}

async function readClipboardCapture(clipboard, nativeImage) {
  // Electron 44 provides async ClipboardItems; readImage and synchronous reads no longer exist.
  const items = await clipboard.read();
  for (const type of IMAGE_TYPES) for (const item of items) {
    if (!item.types.includes(type)) continue;
    const blob = await item.getType(type);
    if (blob.size > IMAGE_LIMIT) throw new Error('클립보드 이미지 제한: 20 MiB');
    const image = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()));
    if (image.isEmpty()) throw new Error('클립보드 이미지를 읽을 수 없습니다. 이미지를 다시 복사해 주세요.');
    const png = image.toPNG();
    if (png.length > IMAGE_LIMIT) throw new Error('클립보드 이미지 제한: 20 MiB');
    return { mode: 'image', imageData: png.toString('base64'), title: '클립보드 이미지' };
  }
  for (const item of items) {
    if (!item.types.includes('text/plain')) continue;
    const blob = await item.getType('text/plain');
    if (blob.size > TEXT_LIMIT) throw new Error('클립보드 텍스트 제한: 1 MiB');
    const text = await blob.text(); if (text.trim()) return textCapture(text);
  }
  for (const item of items) {
    if (!item.types.includes('electron application/bookmark')) continue;
    const bookmark = await item.getType('electron application/bookmark');
    const value = textCapture(bookmark.url);
    if (value.mode !== 'bookmark') throw new Error('클립보드 북마크는 HTTP/HTTPS 주소여야 합니다.');
    return { ...value, title: String(bookmark.title || '').slice(0, 255) };
  }
  return textCapture(await clipboard.readText());
}

module.exports = { readClipboardCapture, textCapture };
