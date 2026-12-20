import browser, { type Runtime } from 'webextension-polyfill';
import { preferences } from '@/share/core/prefs';
import { canStyle } from '@/share/core/styles';
import {
  type FrameRequest,
  type InstallRequest,
  type Management,
  t,
} from '@/share/pages/api';
import { reconcile } from './core/apply';
import { stylesTransaction } from './core/db';
import { manage } from './core/manage';
import { installPage } from './core/remote';
import { runUpdates, schedule } from './core/update';

function refresh(tabId: number, frameId?: number) {
  return browser.tabs
    .sendMessage(tabId, 'refresh', frameId == null ? {} : { frameId })
    .catch(() => {});
}

async function changed() {
  void browser.runtime.sendMessage('changed').catch(() => {});
  for (const tab of await browser.tabs.query({})) {
    if (tab.id != null) void refresh(tab.id);
  }
}

async function handle(
  message: Management | FrameRequest | InstallRequest,
  sender: Runtime.MessageSender,
) {
  const { url, tab, frameId } = sender;
  if (sender.id !== browser.runtime.id)
    throw new Error(t('errorSenderMismatch'));
  if (message.action === 'usoInstalled') {
    const id =
      url &&
      /^https?:\/\/userstyles\.org\/styles\/(\d+)(?:[/?#]|$)/.exec(url)?.[1];
    if (!id || frameId !== 0) return false;
    return (await stylesTransaction()).some(
      s =>
        s.url &&
        /^https?:\/\/userstyles\.org\/styles\/(\d+)(?:[/?#]|$)/.exec(
          s.url,
        )?.[1] === id,
    );
  }
  if (message.action === 'install' || message.action === 'freestyler') {
    if (!url || frameId !== 0 || tab?.id == null)
      throw new Error(t('errorInstallSourceMismatch'));
    let page: string;
    if (message.action === 'freestyler') {
      const id = /^https?:\/\/freestyler\.ws\/style\/(\d+)(?:\/|$)/.exec(
        url,
      )?.[1];
      if (!id) throw new Error(t('errorInvalidFreestylerPage'));
      const [result] = await browser.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: () => Reflect.get(window, 'PageParams')?.getParams(),
      });
      if (!result?.result || typeof result.result !== 'object')
        throw new Error(t('errorFreestylerOptionsFailed'));
      const query = encodeURIComponent(
        JSON.stringify([{ id, params: result.result }]),
      );
      page = installPage(
        { code: `/api/v2/get_css.php?json=${query}`, name: message.name, url },
        url,
      );
    } else page = installPage(message.source, url);
    await browser.tabs.create({
      url: browser.runtime.getURL(`${page}&from=${tab.id}`),
    });
    return;
  }
  if (message.action !== 'apply') {
    if (!url?.startsWith(browser.runtime.getURL('/')))
      throw new Error(t('errorExtensionOnly'));
    return manage(message, changed);
  }
  if (tab?.id == null || frameId == null || !canStyle(url))
    throw new Error(t('xStyleUnavailableForURL'));
  const tabId = tab.id;
  const settings = await preferences();
  const disabled =
    settings.disableAll || (settings['only-applies-html'] && !message.html);
  const styles = disabled ? [] : await stylesTransaction();
  if (!disabled && message.preview) {
    const { id, sections } = message.preview;
    const current = styles.find(s => s.id === id);
    if (current) Object.assign(current, { sections, enabled: true });
    else
      styles.push({
        id,
        sections,
        enabled: true,
        type: 'css',
        name: '',
        code: '',
        lastModified: 0,
        advanced: { item: {}, saved: {} },
      });
  }
  const result = await reconcile(
    message.applied,
    styles,
    url,
    (method, { css, origin }) =>
      browser.scripting[method]({
        target: { tabId, frameIds: [frameId] },
        css,
        origin,
      }),
  );
  if (frameId === 0) {
    const text =
      settings['show-badge'] && result.applied.length
        ? String(result.applied.length)
        : '';
    void browser.action.setBadgeText({ tabId, text });
  }
  return result;
}

async function menus() {
  const settings = await preferences();
  await browser.contextMenus.removeAll();
  const contexts = ['action'] as const;
  browser.contextMenus.create({
    id: 'openManage',
    title: t('openManage'),
    contexts: [...contexts],
  });
  for (const id of ['show-badge', 'disableAll'] as const) {
    browser.contextMenus.create({
      id,
      type: 'checkbox',
      title: t(id === 'show-badge' ? 'menuShowBadge' : 'disableAllStyles'),
      contexts: [...contexts],
      checked: settings[id],
    });
  }
}

browser.runtime.onMessage.addListener(
  (message: unknown, sender: Runtime.MessageSender) =>
    handle(message as Management | FrameRequest | InstallRequest, sender).then(
      value => ({ ok: true, value }),
      error => ({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }),
    ),
);
browser.runtime.onInstalled.addListener(menus);
browser.runtime.onStartup.addListener(menus);
browser.runtime.onInstalled.addListener(schedule);
browser.runtime.onStartup.addListener(schedule);
browser.alarms.onAlarm.addListener(({ name }) => runUpdates(name, changed));
browser.contextMenus.onClicked.addListener(({ menuItemId, checked }) => {
  if (menuItemId === 'openManage') void browser.runtime.openOptionsPage();
  else if (menuItemId === 'show-badge' || menuItemId === 'disableAll')
    void preferences({ [menuItemId]: checked });
});
browser.commands.onCommand.addListener(async command => {
  if (command === 'openManage') await browser.runtime.openOptionsPage();
  if (command === 'styleDisableAll')
    await preferences({ disableAll: !(await preferences()).disableAll });
});
browser.storage.onChanged.addListener(changes => {
  if (changes.settings) {
    void schedule();
    void menus();
    void changed();
  }
});
browser.permissions.onAdded.addListener(changed);
browser.permissions.onRemoved.addListener(changed);
for (const event of [
  browser.webNavigation.onHistoryStateUpdated,
  browser.webNavigation.onReferenceFragmentUpdated,
]) {
  event.addListener(({ tabId, frameId }) => {
    void refresh(tabId, frameId);
  });
}
