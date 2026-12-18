import { defineContentScript } from 'wxt/utils/define-content-script';
import { request, t, type InstallSource } from '../share/pages/api';

export default defineContentScript({
  matches: [
    '*://*.github.io/*',
    '*://*.gitee.io/*',
    '*://*.firefoxcn.net/*',
    '*://userstyles.org/*',
    '*://freestyler.ws/*',
  ],
  main() {
    const meta = (rel: string) => document.querySelector(`link[rel="${rel}"]`)?.getAttribute('href') || '';
    function open(source: InstallSource) {
      if (!source.code) return alert(t('fileTypeUnknown'));
      void request({ action: 'install', source }).catch((error) => alert(String(error)));
    }
    function install() {
      const md5Url = meta('xstyle-md5-url') || meta('stylish-md5-url');
      const id = location.hostname === 'userstyles.org' && /\/(\d+)\.md5/.exec(md5Url)?.[1];
      open({
        code: id ? `https://userstyles.org/api/v1/styles/${id}` : meta('xstyle-code') || meta('stylish-code-chrome'),
        name: meta('xstyle-name') || document.querySelector('#stylish-description')?.textContent?.trim(),
        url: meta('xstyle-id-url') || meta('stylish-id-url') || location.href,
        md5Url,
      });
    }
    document.addEventListener('xstyleInstall', install);
    if (location.hostname === 'userstyles.org') {
      for (const name of ['stylishInstallChrome', 'stylishUpdateChrome']) document.addEventListener(name, install);
      document.dispatchEvent(new CustomEvent('styleCanBeInstalledChrome'));
    }
    if (location.hostname === 'freestyler.ws') {
      document.addEventListener('xstyleFsInstall', () => {
        const id = location.pathname.match(/\/style\/(\d+)/)?.[1];
        if (!id) return;
        const params = JSON.parse(meta('xstyle-fs-param') || '{}');
        open({
          code: `/api/v2/get_css.php?json=${encodeURIComponent(JSON.stringify([{ id, params }]))}`,
          name: document.querySelector('h1')?.textContent?.trim(),
          url: location.href,
        });
      });
    }
    if (location.origin + location.pathname === 'https://ext.firefoxcn.net/xstyle/install/open.html') {
      const params = new URLSearchParams(location.search);
      if (params.get('code')) open({ code: params.get('code')!, name: params.get('name') ?? '' });
    }
  },
});
