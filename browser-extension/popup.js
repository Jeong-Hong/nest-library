(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', async () => {
    const Core = NestExtension, client = Core.createClient(chrome, fetch);
    const byId = id => document.getElementById(id);
    const buttons = ['save-bookmark', 'save-visible', 'save-screenshot'].map(byId);
    const status = byId('connection-status'), captureStatus = byId('capture-status');
    let tab, ready = false, busy = false;
    const refreshButtons = () => buttons.forEach(button => { button.disabled = !ready || busy; });
    byId('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage().catch(() => { status.textContent = '확장 관리 화면에서 연결 설정을 열어 주세요.'; }));
    for (const button of buttons) button.addEventListener('click', async () => {
      if (!ready || busy) return;
      busy = true; refreshButtons(); captureStatus.className = 'status result'; captureStatus.textContent = '저장 중…';
      try {
        const defaults = { tags: Core.parseTags(byId('tags').value), folderId: Core.checkedFolder(byId('folder').value) };
        await chrome.storage.local.set({ [Core.DEFAULTS_KEY]: defaults });
        const response = await chrome.runtime.sendMessage({ action: 'collect', mode: button.dataset.mode, tabId: tab.id, ...defaults });
        if (!response?.ok) throw new Error(response?.message || '저장 결과를 확인할 수 없어요.');
        captureStatus.textContent = Core.safeMessage(response.message); captureStatus.className = 'status result success';
      } catch (error) { captureStatus.textContent = Core.safeMessage(error.message); captureStatus.className = 'status result error'; }
      finally { busy = false; refreshButtons(); }
    });
    try {
      await client.restrictStorage();
      const stored = await chrome.storage.local.get([Core.DEFAULTS_KEY, Core.RESULT_KEY]);
      const defaults = stored[Core.DEFAULTS_KEY] || {};
      byId('tags').value = Core.checkedTags(defaults.tags || []).join(', ');
      if (stored[Core.RESULT_KEY]?.message) byId('last-result').textContent = `최근 수집: ${Core.safeMessage(stored[Core.RESULT_KEY].message)}`;
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !Number.isInteger(tab.id)) throw new Error('현재 웹 페이지에서 확장을 열어 주세요.');
      const url = Core.checkedURL(tab.url);
      byId('page-title').textContent = String(tab.title || new URL(url).hostname).slice(0, 255);
      byId('page-url').textContent = url;
      await client.status();
      const folders = await client.folders();
      const mappings = new Map(folders.map(folder => [folder.id, folder]));
      for (const folder of folders) {
        let parent = folder.parentId, depth = 0;
        const visited = new Set([folder.id]);
        while (parent && mappings.has(parent) && !visited.has(parent) && depth < 12) { visited.add(parent); depth++; parent = mappings.get(parent).parentId; }
        const option = document.createElement('option'); option.value = folder.id; option.textContent = `${'　'.repeat(depth)}${folder.name}`; byId('folder').appendChild(option);
      }
      const selected = Core.checkedFolder(defaults.folderId);
      byId('folder').value = selected && mappings.has(selected) ? selected : '';
      status.textContent = 'Nest Library 연결됨'; status.className = 'status success'; ready = true;
      await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
    } catch (error) { status.textContent = Core.safeMessage(error.message); status.className = 'status error'; }
    finally { refreshButtons(); }
  });
})();
