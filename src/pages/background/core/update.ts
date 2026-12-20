import browser from 'webextension-polyfill';
import { t } from '../../../share/core/i18n';
import { preferences } from '../../../share/core/prefs';
import type { Comparison } from '../../../share/pages/api';
import { replaceStyles, stylesTransaction } from './db';
import { download, remoteUrl } from './remote';

export async function load(value: string) {
  const url = remoteUrl(value);
  const origins = [`${url.protocol}//${url.hostname}/*`];
  if (!(await browser.permissions.contains({ origins })))
    throw new Error(t('errorMissingSitePermission', [url.origin]));
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${url.origin}：HTTP ${response.status}`);
  return response.text();
}

export async function check(id: number, automatic = false) {
  const old = (await stylesTransaction()).find(style => style.id === id);
  if (!old?.updateUrl || (automatic && !old.autoUpdate)) return;
  const next = await download(
    { code: old.updateUrl, url: old.url, md5Url: old.md5Url, name: old.name },
    load,
    old,
  );
  if (next) return { old, next };
}

export async function update(
  { old, next }: Comparison,
  changed: () => void,
  automatic = false,
) {
  const { id } = old;
  let updated = false;
  await replaceStyles(
    styles => [styles.find(style => style.id === id)],
    (store, [current]) => {
      if (
        !current ||
        current.lastModified !== old.lastModified ||
        current.code !== old.code ||
        current.updateUrl !== old.updateUrl
      )
        throw new Error(t('errorStyleChangedDuringUpdate', [old.name]));
      if (automatic && !current.autoUpdate) return;
      store.put({
        ...current,
        ...next,
        id,
        enabled: current.enabled,
        autoUpdate: current.autoUpdate,
      });
      updated = true;
    },
  );
  if (updated) changed();
  return updated;
}

const periodic = 'updateStyles';
const resume = 'resumeUpdates';
let running = false;

export async function schedule() {
  if (!(await preferences())['auto-update']) {
    await browser.alarms.clear(periodic);
    await browser.alarms.clear(resume);
    await browser.storage.local.remove('pendingUpdates');
    return;
  }
  if (!(await browser.alarms.get(periodic)))
    browser.alarms.create(periodic, {
      delayInMinutes: 1,
      periodInMinutes: 240,
    });
  if ((await browser.storage.local.get('pendingUpdates')).pendingUpdates)
    browser.alarms.create(resume, { delayInMinutes: 1 });
}

export async function runUpdates(name: string, changed: () => void) {
  if (running || ![periodic, resume].includes(name)) return;
  running = true;
  try {
    if (!(await preferences())['auto-update']) return;
    const stored = await browser.storage.local.get('pendingUpdates');
    const ids = (stored.pendingUpdates as number[] | undefined) ?? [];
    if (!ids.length && name === periodic) {
      for (const style of await stylesTransaction()) {
        if (style.updateUrl && style.autoUpdate) ids.push(style.id);
      }
    }
    if (ids.length) {
      await browser.storage.local.set({ pendingUpdates: ids });
      browser.alarms.create(resume, { periodInMinutes: 1 });
    }
    while (ids.length && (await preferences())['auto-update']) {
      await check(ids[0]!, true)
        .then(result => result && update(result, changed, true))
        .catch(error => console.warn(`xStyle：样式 ${ids[0]} 更新失败`, error));
      ids.shift();
      await browser.storage.local.set({ pendingUpdates: ids });
    }
    await browser.storage.local.remove('pendingUpdates');
    await browser.alarms.clear(resume);
  } finally {
    running = false;
  }
}
