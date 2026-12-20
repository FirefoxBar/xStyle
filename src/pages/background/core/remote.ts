import { compile, parseStyleJSON } from '../../../share/core/compiler';
import { t } from '../../../share/core/i18n';
import { usoKey } from '../../../share/core/styles';
import type { BasicStyle, SavedStyle } from '../../../share/core/types';
import type { InstallSource } from '../../../share/pages/api';

export function remoteUrl(value: string, base?: string) {
  const url = new URL(value, base);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    throw new Error(t('errorUnsupportedDownloadUrl'));
  return url;
}

export function installPage(source: InstallSource, page: string) {
  const { hostname, pathname } = remoteUrl(page);
  if (
    /\.user\.css$/i.test(pathname) &&
    source.code === page &&
    !source.md5Url &&
    !source.url
  )
    return `options.html?${new URLSearchParams({ action: 'install', code: page })}`;
  if (
    !/^(?:(?:[\w-]+\.)*(?:github\.io|gitee\.io|firefoxcn\.net)|userstyles\.org|freestyler\.ws)$/.test(
      hostname,
    )
  )
    throw new Error(t('errorUnsupportedInstallSite'));
  const code = remoteUrl(source.code, page).href;
  const params = new URLSearchParams({
    action: 'install',
    code,
    name: source.name || '',
  });
  if (source.url && remoteUrl(source.url, page).origin === new URL(page).origin)
    params.set('url', remoteUrl(source.url, page).href);
  if (source.md5Url) params.set('md5Url', remoteUrl(source.md5Url, page).href);
  return `options.html?${params}`;
}

interface UsoSetting {
  install_key: string;
  setting_type: string;
  label: string;
  style_setting_options: {
    install_key: string;
    label: string;
    value: string;
  }[];
}

function usoItems(settings: UsoSetting[]) {
  const item: BasicStyle['advanced']['item'] = Object.create(null);
  for (const setting of settings) {
    const {
      setting_type: type,
      label: title,
      style_setting_options: options,
    } = setting;
    const key = usoKey(setting.install_key);
    if (type === 'color' || type === 'text')
      item[key] = { type, title, default: options[0]!.value };
    else if (type === 'dropdown' || type === 'image') {
      const option = Object.fromEntries(
        options.map(o => [
          usoKey(o.install_key),
          { title: o.label, value: o.value },
        ]),
      );
      item[key] = { type, title, option };
    } else throw new Error(t('errorUnsupportedAdvanced', [type]));
  }
  return item;
}

export async function download(
  source: InstallSource,
  load: (url: string) => Promise<string>,
  old?: SavedStyle,
) {
  const { code: updateUrl, md5Url } = source;
  const originalMd5 = md5Url ? (await load(md5Url)).trim() : undefined;
  if (originalMd5 && originalMd5 === old?.originalMd5) return;
  const usoId =
    new URL(updateUrl).hostname === 'userstyles.org' &&
    md5Url?.match(/\/(\d+)\.md5/)?.[1];
  const text = await load(
    usoId ? `https://userstyles.org/api/v1/styles/${usoId}` : updateUrl,
  );
  if (/^\s*</.test(text)) throw new Error(t('errorDownloadIsWebpage'));
  const saved = old?.advanced.saved;
  let style: BasicStyle;
  if (/^\s*\{/.test(text)) {
    const json = JSON.parse(text);
    if (typeof json.css === 'string') {
      style = await compile(json.css, {
        name: json.name,
        advanced: {
          item: usoItems(json.style_settings || []),
          saved: saved || {},
        },
      });
    } else
      style = await parseStyleJSON(
        { ...json, name: json.name || source.name },
        saved,
      );
  } else {
    const type = /\.less$/i.test(new URL(updateUrl).pathname)
      ? 'less'
      : /\.scss$/i.test(new URL(updateUrl).pathname)
        ? 'sass'
        : old?.type;
    style = await compile(text, {
      type,
      advanced: { item: {}, saved: saved || {} },
    });
  }
  style.name =
    old?.name ||
    style.name ||
    source.name ||
    new URL(updateUrl).pathname.split('/').pop() ||
    '';
  if (!style.name.trim()) throw new Error(t('errorMissingStyleName'));
  if (
    old &&
    old.code === style.code &&
    old.originalMd5 === originalMd5 &&
    JSON.stringify(old.advanced) === JSON.stringify(style.advanced)
  )
    return;
  return {
    ...style,
    name: style.name,
    enabled: old?.enabled ?? true,
    autoUpdate: old?.autoUpdate ?? false,
    url: source.url || updateUrl,
    updateUrl,
    md5Url,
    originalMd5,
    lastModified: Date.now(),
  };
}
