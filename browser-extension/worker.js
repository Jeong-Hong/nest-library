'use strict';
importScripts('shared.js');
const Core = NestExtension;
const client = Core.createClient(chrome, fetch);
client.restrictStorage().catch(() => {});

async function remember(result, tabId) {
  await chrome.storage.local.set({ [Core.RESULT_KEY]: { ...result, at: new Date().toISOString() } });
  if (Number.isInteger(tabId) && tabId >= 0) {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: result.ok ? '#168269' : '#b9424b' });
    await chrome.action.setBadgeText({ tabId, text: result.ok ? 'OK' : '!' });
  }
}

async function popupCapture(message) {
  if (!Number.isInteger(message.tabId) || message.tabId < 0 || !['bookmark', 'visible', 'screenshot'].includes(message.mode)) throw new Error('올바른 현재 탭과 수집 방식을 선택해 주세요.');
  const tab = await chrome.tabs.get(message.tabId);
  if (!tab.active || !Number.isInteger(tab.windowId)) throw new Error('현재 탭에서 확장을 다시 열어 주세요.');
  const url = Core.checkedURL(tab.url);
  const input = { mode: message.mode, url, title: tab.title || new URL(url).hostname, tags: Core.checkedTags(message.tags || []), folderId: Core.checkedFolder(message.folderId) };
  if (message.mode === 'visible') {
    const before = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (before[0]?.id !== tab.id || before[0]?.url !== tab.url) throw new Error('탭이 바뀌었어요. 현재 탭에서 다시 시도해 주세요.');
    const imageData = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const after = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (after[0]?.id !== tab.id || after[0]?.url !== tab.url) throw new Error('캡처 중 탭이 바뀌어 저장을 중단했어요.');
    input.mode = 'image'; input.imageData = Core.checkedPNG(imageData);
  }
  return client.capture(input);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('popup.html')) return false;
  if (message?.action !== 'collect') return false;
  popupCapture(message).then(async result => {
    const response = { ok: true, ...result }; await remember(response, message.tabId).catch(() => {}); sendResponse(response);
  }).catch(async error => {
    const response = { ok: false, status: 'error', message: Core.safeMessage(error.message) };
    await remember(response, message.tabId).catch(() => {}); sendResponse(response);
  });
  return true;
});

function addMenu(properties) {
  return new Promise((resolve, reject) => {
    chrome.contextMenus.create(properties, () => {
      if (chrome.runtime.lastError) reject(new Error('수집 메뉴를 만들지 못했어요.')); else resolve();
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll().then(async () => {
    const documentUrlPatterns = ['http://*/*', 'https://*/*'];
    await addMenu({ id: 'nest-image', title: 'Nest Library에 이미지 저장', contexts: ['image'], documentUrlPatterns, targetUrlPatterns: documentUrlPatterns });
    await addMenu({ id: 'nest-link', title: 'Nest Library에 링크 북마크', contexts: ['link'], documentUrlPatterns, targetUrlPatterns: documentUrlPatterns });
  }).catch(() => {});
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!['nest-image', 'nest-link'].includes(info.menuItemId)) return;
  (async () => {
    const defaults = (await chrome.storage.local.get(Core.DEFAULTS_KEY))[Core.DEFAULTS_KEY] || {};
    const url = Core.checkedURL(info.menuItemId === 'nest-image' ? info.srcUrl : info.linkUrl);
    // Images keep their filename; linked bookmarks use the target host rather than an unrelated page title.
    const title = info.menuItemId === 'nest-image' ? '' : new URL(url).hostname;
    const result = await client.capture({ mode: info.menuItemId === 'nest-image' ? 'download' : 'bookmark', url, title, tags: Core.checkedTags(defaults.tags || []), folderId: Core.checkedFolder(defaults.folderId) });
    await remember({ ok: true, ...result }, tab?.id).catch(() => {});
  })().catch(async error => {
    await remember({ ok: false, status: 'error', message: Core.safeMessage(error.message) }, tab?.id).catch(() => {});
  });
});
