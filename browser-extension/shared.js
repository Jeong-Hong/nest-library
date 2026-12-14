(function (scope) {
  'use strict';
  const DEFAULT_BASE_URL = 'http://127.0.0.1:41597';
  const CONNECTION_KEY = 'nestConnection';
  const DEFAULTS_KEY = 'nestCaptureDefaults';
  const RESULT_KEY = 'nestLastResult';
  const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
  const MAX_BODY_BYTES = 30 * 1024 * 1024;

  function checkedBaseURL(input) {
    if (typeof input !== 'string' || !/^http:\/\/127\.0\.0\.1(?::\d{1,5})?\/?$/.test(input.trim())) throw new Error('연결 주소는 http://127.0.0.1:포트 형식이어야 해요.');
    const url = new URL(input.trim());
    if (url.hostname !== '127.0.0.1' || url.protocol !== 'http:' || (url.port && Number(url.port) < 1)) throw new Error('올바른 로컬 연결 포트를 입력해 주세요.');
    return url.origin;
  }

  function checkedToken(input) {
    if (typeof input !== 'string') throw new Error('앱에서 표시하는 연결 토큰을 입력해 주세요.');
    const token = input.trim();
    if (!/^[A-Za-z0-9._~+\/-]{1,512}={0,2}$/.test(token)) throw new Error('토큰에는 공백이나 줄바꿈을 넣을 수 없어요.');
    return token;
  }

  function checkedURL(input) {
    if (typeof input !== 'string' || input.length > 8192 || /[\u0000-\u0020\u007f]/.test(input)) throw new Error('올바른 HTTP/HTTPS 웹 주소가 필요해요.');
    let url;
    try { url = new URL(input); } catch { throw new Error('올바른 HTTP/HTTPS 웹 주소가 필요해요.'); }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('인증 정보가 없는 HTTP/HTTPS 웹 주소만 저장할 수 있어요.');
    return url.href;
  }

  function checkedTags(value) {
    if (!Array.isArray(value) || value.length > 200) throw new Error('태그는 최대 200개까지 지정할 수 있어요.');
    const seen = new Set();
    return value.map(tag => {
      if (typeof tag !== 'string' || !tag.trim() || tag.trim().length > 128 || /[\u0000-\u001f\u007f]/.test(tag)) throw new Error('태그 이름은 1–128자로 입력해 주세요.');
      return tag.trim();
    }).filter(tag => { const key = tag.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
  }

  function parseTags(input) {
    if (typeof input !== 'string') throw new Error('태그를 쉼표로 구분해 주세요.');
    return checkedTags(input.split(',').map(tag => tag.trim()).filter(Boolean));
  }

  function checkedFolder(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value)) throw new Error('올바른 저장 폴더를 선택해 주세요.');
    return value;
  }

  function checkedPNG(value) {
    if (typeof value !== 'string' || !value) throw new Error('이미지 데이터를 받지 못했습니다. 페이지를 새로고침한 뒤 다시 시도하세요.');
    if (value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 22) throw new Error('PNG 이미지는 20 MiB까지 저장할 수 있어요.');
    const match = value.match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[1].length % 4 !== 0 || !match[1].startsWith('iVBORw0KGgo')) throw new Error('올바른 PNG 화면 데이터가 필요해요.');
    const base64 = match[1], bytes = base64.length / 4 * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
    if (bytes > MAX_IMAGE_BYTES) throw new Error('PNG 이미지는 20 MiB까지 저장할 수 있어요.');
    return value;
  }

  function capturePayload(input) {
    if (!input || !['bookmark', 'download', 'video', 'screenshot', 'image'].includes(input.mode)) throw new Error('지원하지 않는 수집 방식이에요.');
    const payload = {
      mode: input.mode, url: checkedURL(input.url), title: String(input.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 255),
      tags: checkedTags(input.tags || []), folderId: checkedFolder(input.folderId)
    };
    if (input.mode === 'image') payload.imageData = checkedPNG(input.imageData);
    for(const key of ['sourcePageUrl','sourceImageUrl'])if(input[key])payload[key]=checkedURL(input[key]);
    if(input.requestId){if(typeof input.requestId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(input.requestId))throw new Error('잘못된 수집 요청 ID입니다.');payload.requestId=input.requestId;}
    if (new TextEncoder().encode(JSON.stringify(payload)).length > MAX_BODY_BYTES) throw new Error('수집 요청은 30 MiB까지 보낼 수 있어요.');
    return payload;
  }

  function safeMessage(message, token = '') {
    let output = String(message || '연결을 확인해 주세요.');
    if (token) output = output.split(token).join('[비공개]');
    return output.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 300);
  }

  function resultMessage(result) {
    if (Array.isArray(result?.added) && result.added.length) return { status: 'saved', message: 'Nest Library에 저장했어요.' };
    if (Array.isArray(result?.duplicates) && result.duplicates.length) return { status: 'duplicate', message: '이미 라이브러리에 있는 자료예요.' };
    if (Array.isArray(result?.skipped) && result.skipped.length) throw new Error('앱이 자료를 가져오지 못했어요. 지원 형식과 크기를 확인해 주세요.');
    throw new Error('앱에서 저장 결과를 확인할 수 없어요.');
  }

  function createClient(chromeAPI, fetchAPI) {
    async function restrictStorage() {
      if (chromeAPI.storage.local.setAccessLevel) await chromeAPI.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    }
    async function loadConnection() {
      const stored = await chromeAPI.storage.local.get(CONNECTION_KEY);
      const connection = stored[CONNECTION_KEY];
      if (!connection?.token) throw new Error('연결 설정에서 앱 주소와 토큰을 저장해 주세요.');
      return { baseURL: checkedBaseURL(connection.baseURL || DEFAULT_BASE_URL), token: checkedToken(connection.token) };
    }
    async function saveConnection(baseURL, token) {
      const connection = { baseURL: checkedBaseURL(baseURL), token: checkedToken(token) };
      await restrictStorage(); await chromeAPI.storage.local.set({ [CONNECTION_KEY]: connection });
      return { baseURL: connection.baseURL };
    }
    async function request(route, payload, connection) {
      const config = connection || await loadConnection();
      const baseURL = checkedBaseURL(config.baseURL), token = checkedToken(config.token);
      const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 25000);
      try {
        const response = await fetchAPI(`${baseURL}${route}`, {
          method: payload ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
          ...(payload ? { body: JSON.stringify(payload) } : {}),
          credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal
        });
        if (response.status === 401) throw new Error('연결 토큰이 맞지 않아요. 앱의 토큰을 다시 복사해 주세요.');
        if (response.status === 403) throw new Error('앱이 이 확장의 연결을 허용하지 않았어요.');
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(safeMessage(result?.error || `앱 요청 실패 (HTTP ${response.status})`, token));
        if (result === null) throw new Error('앱 응답을 읽을 수 없어요.');
        return result;
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') throw new Error('응답이 늦어요. 앱에서 저장 여부를 확인해 주세요.');
        if (error.name === 'TypeError') throw new Error('Nest Library의 로컬 API가 켜져 있는지 확인해 주세요.');
        throw new Error(safeMessage(error.message, token));
      } finally { clearTimeout(timeout); }
    }
    async function status(connection) {
      const result = await request('/api/status', undefined, connection);
      if (result.application !== 'Nest Library' || result.version !== 1) throw new Error('Nest Library API v1에 연결되지 않았어요.');
      return result;
    }
    async function folders() {
      const result = await request('/api/folders');
      if (!Array.isArray(result) || result.length > 10000 || result.some(folder => !folder || typeof folder.name !== 'string' || folder.name.length > 255 || typeof folder.id !== 'string' || checkedFolder(folder.id) !== folder.id)) throw new Error('저장 폴더 목록을 읽을 수 없어요.');
      return result;
    }
    async function capture(input) {
      const payload = capturePayload(input), connection = await loadConnection();
      await status(connection);
      return resultMessage(await request('/api/capture', payload, connection));
    }
    async function requireVideoCapture(connection, url) {
      const capabilities = await status(connection);
      if (capabilities.videoCapture !== true) throw new Error('영상 수집을 사용하려면 Nest Library 앱을 0.10.0 이상으로 업데이트하세요.');
      if (url) {
        const target = new URL(url);
        const xHost = /^(?:www\.)?(?:x\.com|twitter\.com)$|^mobile\.twitter\.com$/i;
        if (xHost.test(target.hostname) && /\/status\/\d/.test(target.pathname) && capabilities.xVideoCapture !== true) {
          throw new Error('X 게시물 영상 수집을 사용하려면 Nest Library 앱을 0.10.1 이상으로 업데이트하세요.');
        }
      }
    }
    async function enqueue(input){const config=await loadConnection(),payload=capturePayload(input);if(payload.mode==='video')await requireVideoCapture(config,payload.url);else await status(config);return request('/api/capture/jobs',payload,config);}
    async function jobs(){const value=await request('/api/capture/jobs');if(!value||!Array.isArray(value.jobs))throw new Error('수집 대기열을 읽을 수 없습니다. 앱을 업데이트하세요.');return value;}
    async function jobAction(id,action){if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!['retry','cancel'].includes(action))throw new Error('Invalid queue action');return request('/api/capture/jobs/'+id+'/'+action,{});}
    return { restrictStorage, loadConnection, saveConnection, status, folders, capture,enqueue,jobs,jobAction,requireVideoCapture };
  }

  const api = { DEFAULT_BASE_URL, CONNECTION_KEY, DEFAULTS_KEY, RESULT_KEY, MAX_IMAGE_BYTES, MAX_BODY_BYTES, checkedBaseURL, checkedToken, checkedURL, checkedTags, parseTags, checkedFolder, checkedPNG, capturePayload, safeMessage, resultMessage, createClient };
  scope.NestExtension = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
