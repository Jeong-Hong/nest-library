'use strict';

const X_HOSTS = new Set(['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);
const MAX_METADATA_BYTES = 1024 * 1024;

function xVideoPost(url) {
  const { hostname, pathname } = new URL(url);
  if (!X_HOSTS.has(hostname)) return null;
  const match = pathname.match(/^\/(?:[a-z0-9_]+|i\/web)\/status\/(\d{1,20})(?:\/video\/([1-4]))?\/?$/i);
  return match ? { id: match[1], index: Number(match[2] || 1) - 1 } : null;
}

function isPublicXMp4(value) {
  if (typeof value !== 'string' || value.length > 8192) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  return url.origin === 'https://video.twimg.com' && !url.username && !url.password && /\.mp4$/i.test(url.pathname);
}

function publicMp4(variants) {
  if (!Array.isArray(variants)) return null;
  return variants
    .filter(variant => variant?.content_type === 'video/mp4' && isPublicXMp4(variant.url))
    .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0))[0]?.url || null;
}

async function resolveXVideo(post, signal) {
  const url = new URL('https://cdn.syndication.twimg.com/tweet-result');
  const token = ((Number(post.id) / 1e15) * Math.PI).toString(36).replace(/[0.]/g, '');
  url.search = new URLSearchParams({ id: post.id, token, lang: 'en' });
  const timeout = AbortSignal.timeout(12000);
  let response, reader;
  try {
    response = await fetch(url, { redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if ([401, 403, 404, 410].includes(response.status)) throw new Error('X에서 공개 게시물 정보를 받을 수 없습니다. 게시물 공개 상태를 확인해 주세요.');
    if (!response.ok) throw new Error('X 게시물 조회 HTTP ' + response.status);
    if (!response.body || Number(response.headers.get('content-length')) > MAX_METADATA_BYTES) throw new Error('X 게시물 정보를 읽지 못했습니다.');
    reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_METADATA_BYTES) throw new Error('X 게시물 정보를 읽지 못했습니다.');
      chunks.push(Buffer.from(value));
    }
    let data;
    try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new Error('X 게시물 정보를 읽지 못했습니다.'); }
    if (data?.id_str !== post.id || data.__typename !== 'Tweet' || data.possibly_sensitive || data.user?.protected || data.limited_actions?.length || data.withheld_in_countries?.length) {
      throw new Error('X에서 공개 조회 가능한 게시물 정보를 제공하지 않습니다.');
    }
    const media = Array.isArray(data.mediaDetails) ? data.mediaDetails.filter(item => ['video', 'animated_gif'].includes(item?.type)) : [];
    const selected = media[post.index];
    if (selected?.video_info?.downloadInfo?.allowDownload === false) throw new Error('X에서 이 영상의 다운로드를 허용하지 않습니다.');
    let variants = selected?.video_info?.variants;
    if (!media.length && post.index === 0 && Array.isArray(data.video?.variants)) {
      variants = data.video.variants.map(variant => ({ content_type: variant?.type, url: variant?.src, bitrate: variant?.bitrate }));
    }
    const source = publicMp4(variants);
    if (!source) throw new Error('이 X 게시물에서 직접 다운로드할 수 있는 공개 MP4를 찾지 못했습니다.');
    return source;
  } catch (error) {
    signal?.throwIfAborted();
    if (timeout.aborted) throw new Error('X 게시물 조회가 지연됐습니다. 다시 시도해 주세요.');
    throw error;
  } finally {
    if (reader) await reader.cancel().catch(() => {});
    else await response?.body?.cancel().catch(() => {});
  }
}

module.exports = { xVideoPost, resolveXVideo, isPublicXMp4 };
