import { defineContentScript } from 'wxt/utils/define-content-script';
import browser from 'webextension-polyfill';
import { usoKey } from '../share/core/styles';
import { request, t, type InstallSource } from '../share/pages/api';

async function selections() {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    '#advancedsettings_area :is(select,input[type=radio]:checked,input[type=text],input[type=color])[name]',
  );
  const saved: Record<string, string> = Object.create(null);
  for (const field of fields) {
    const key = usoKey(field.name.replace(/^ik-/, ''));
    if (field.type === 'text' || field.type === 'color') saved[key] = field.value;
    else if (field.value === 'user-url') {
      const input = field.nextElementSibling;
      if (input instanceof HTMLInputElement && input.value) saved[key] = input.value;
    } else if (field.value === 'user-upload') {
      const file = field.parentElement?.querySelector<HTMLInputElement>('input[type=file]')?.files?.[0];
      if (file?.type.startsWith('image/')) {
        saved[key] = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
      }
    } else saved[key] = usoKey(field.value.replace(/^ik-/, ''));
  }
  return saved;
}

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
    let pending: string | undefined;
    browser.runtime.onMessage.addListener((message: unknown) => {
      if (pending !== location.href) return;
      if (message === 'usoSelections' && location.hostname === 'userstyles.org') return selections();
      if (message === 'installed') {
        pending = undefined;
        document.dispatchEvent(new CustomEvent('styleInstalled'));
      }
    });
    function open(source: InstallSource) {
      if (!source.code) return alert(t('fileTypeUnknown'));
      pending = location.href;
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
      for (const name of ['stylishInstall', 'stylishUpdate', 'stylishInstallChrome', 'stylishUpdateChrome'])
        document.addEventListener(name, install);
      void request({ action: 'usoInstalled' }).then((installed) =>
        document.dispatchEvent(new CustomEvent(installed ? 'styleCanBeUpdatedChrome' : 'styleCanBeInstalledChrome')),
      );
      window.postMessage({ direction: 'from-content-script', message: 'StylishInstalled' }, location.origin);
    }
    if (location.hostname === 'freestyler.ws') {
      const original = document.getElementById('style-install-management-style-install');
      const name = document.querySelector('h1')?.textContent?.trim();
      if (original && /^\/style\/\d+\//.test(location.pathname)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'xStyle';
        button.addEventListener('click', (event) => {
          if (!event.isTrusted) return;
          pending = location.href;
          void request({ action: 'freestyler', name }).catch((error) => alert(String(error)));
        });
        original.before(button);
      }
      document.addEventListener('xstyleFsInstall', () => {
        const id = location.pathname.match(/\/style\/(\d+)/)?.[1];
        if (!id) return;
        const params = JSON.parse(meta('xstyle-fs-param') || '{}');
        open({
          code: `/api/v2/get_css.php?json=${encodeURIComponent(JSON.stringify([{ id, params }]))}`,
          name,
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
