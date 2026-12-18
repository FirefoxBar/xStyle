import { defineContentScript } from 'wxt/utils/define-content-script';
import browser from 'webextension-polyfill';
import { request, type Applied } from '../share/pages/api';

export default defineContentScript({
  matches: ['*://*/*', 'file:///*'],
  runAt: 'document_start',
  allFrames: true,
  main() {
    let applied: Applied[] = [];
    let pending = Promise.resolve();
    let error: string | undefined;
    function refresh() {
      pending = pending
        .then(async () => {
          const html = ['text/html', 'application/xhtml+xml'].includes(document.contentType);
          const result = await request({ action: 'apply', html, applied });
          applied = result.applied;
          error = result.error;
        })
        .catch((reason) => {
          error = String(reason);
        });
    }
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
