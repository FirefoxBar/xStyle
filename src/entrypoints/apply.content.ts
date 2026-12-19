import { defineContentScript } from 'wxt/utils/define-content-script';
import browser, { type Runtime } from 'webextension-polyfill';
import { request, type Applied, type Preview } from '../share/pages/api';

export default defineContentScript({
  matches: ['*://*/*', 'file:///*'],
  runAt: 'document_start',
  allFrames: true,
  main() {
    let applied: Applied[] = [];
    let pending = Promise.resolve();
    let error: string | undefined;
    let editor: Runtime.Port | undefined;
    let preview: Preview | undefined;
    function refresh() {
      pending = pending
        .then(async () => {
          const html = ['text/html', 'application/xhtml+xml'].includes(document.contentType);
          const result = await request({ action: 'apply', html, applied, preview });
          applied = result.applied;
          error = result.error;
        })
        .catch((reason) => {
          error = String(reason);
        });
      return pending;
    }
    browser.runtime.onConnect.addListener((port) => {
      if (port.name !== 'preview' || !port.sender?.url?.startsWith(browser.runtime.getURL('/options.html'))) return;
      editor?.disconnect();
      editor = port;
      preview = undefined;
      void refresh();
      port.onMessage.addListener((data) => {
        const message = data as Preview;
        preview = message;
        void refresh().then(() => {
          if (editor === port && preview === message)
            port.postMessage({ error, matched: applied.some((sheet) => sheet.id === message.id) });
        });
      });
      port.onDisconnect.addListener(() => {
        if (editor !== port) return;
        editor = undefined;
        preview = undefined;
        void refresh();
      });
    });
    browser.runtime.onMessage.addListener((message: unknown) => {
      if (message === 'refresh') refresh();
      if (message === 'status') return pending.then(() => ({ error, ids: applied.map((s) => s.id) }));
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) refresh();
    });
    refresh();
  },
});
