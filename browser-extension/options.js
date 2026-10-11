(function () {
  'use strict';
  document.addEventListener('DOMContentLoaded', async () => {
    const Core = NestExtension, client = Core.createClient(chrome, fetch);
    const byId = id => document.getElementById(id), status = byId('settings-status');
    const buttons = ['save', 'check', 'clear'].map(byId);
    const report = (message, error = false) => { status.textContent = Core.safeMessage(message); status.className = error ? 'status error' : 'status success'; };
    const busy = value => buttons.forEach(button => { button.disabled = value; });
    byId('connection-form').addEventListener('submit', async event => {
      event.preventDefault(); busy(true);
      try {
        await client.saveConnection(byId('base-url').value, byId('token').value);
        byId('base-url').value = Core.checkedBaseURL(byId('base-url').value);
        report('연결 설정을 저장했어요. 연결 확인을 눌러 주세요.');
      } catch (error) { report(error.message, true); }
      finally { busy(false); }
    });
    byId('check').addEventListener('click', async () => {
      busy(true); status.textContent = '연결 확인 중…';
      try {
        const connection = { baseURL: Core.checkedBaseURL(byId('base-url').value), token: Core.checkedToken(byId('token').value) };
        await client.status(connection); report('Nest Library에 연결됐어요. 저장하면 수집을 시작할 수 있습니다.');
      } catch (error) { report(error.message, true); }
      finally { busy(false); }
    });
    byId('clear').addEventListener('click', async () => {
      busy(true);
      try {
        await chrome.storage.local.remove([Core.CONNECTION_KEY, Core.DEFAULTS_KEY, Core.RESULT_KEY]);
        byId('base-url').value = Core.DEFAULT_BASE_URL; byId('token').value = ''; report('연결 설정을 삭제했어요.');
      } catch { report('설정을 삭제하지 못했어요. 다시 시도해 주세요.', true); }
      finally { busy(false); }
    });
    try {
      await client.restrictStorage();
      const stored = (await chrome.storage.local.get(Core.CONNECTION_KEY))[Core.CONNECTION_KEY];
      byId('base-url').value = stored ? Core.checkedBaseURL(stored.baseURL) : Core.DEFAULT_BASE_URL;
      byId('token').value = stored?.token ? Core.checkedToken(stored.token) : '';
    } catch (error) { report(error.message, true); }
  });
})();
