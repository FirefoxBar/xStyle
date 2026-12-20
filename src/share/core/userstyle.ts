import { md5 } from '@noble/hashes/legacy.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { t } from './i18n';
import type { BasicStyle } from './types';

export const headerPattern =
  /^\s*\/\*\s*==UserStyle==([\s\S]*?)==\/UserStyle==\s*\*\/(?:\r?\n){0,2}/i;
export function isUserCss(code: string) {
  return /^\s*@(var|preprocessor)\s/m.test(headerPattern.exec(code)?.[1] ?? '');
}
export const fields = {
  name: 'name',
  author: 'author',
  homepageURL: 'url',
  updateURL: 'updateUrl',
  md5URL: 'md5Url',
  originalMD5: 'originalMd5',
} as const;

export function entries(text: string) {
  const result: string[] = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (!inside && /^\s*@\w/.test(line)) result.push(line.trimStart().slice(1));
    else if (result.length) result[result.length - 1] += `\n${line}`;
    if (line.includes('<<<EOT')) inside = true;
    if (line.includes('EOT;')) inside = false;
  }
  return result.map(entry => entry.trim());
}

export function shareStyle({
  name,
  author,
  url,
  updateUrl,
  md5Url,
  originalMd5,
  type,
  advanced,
  code,
}: BasicStyle) {
  if (!isUserCss(code)) code = code.replace(headerPattern, '');
  // 沿用旧版的更新标识值，不用于签名或完整性验证。
  originalMd5 ||= bytesToHex(md5(utf8ToBytes(code)));
  url ||= `https://ext.firefoxcn.net/xstyle/md5namespace/${originalMd5}`;
  return {
    name,
    author,
    url,
    updateUrl,
    md5Url,
    originalMd5,
    type,
    code,
    advanced: { item: advanced.item },
  };
}

export function userStyle(
  style: BasicStyle | ReturnType<typeof shareStyle>,
  original = style.code,
) {
  const code = style.code.replace(headerPattern, '');
  const lines = ['/* ==UserStyle==', `@type ${style.type}`];
  for (const [tag, key] of Object.entries(fields)) {
    const value = style[key];
    if (!value) continue;
    if (/[\r\n]|\*\//.test(value))
      throw new Error(t('errorInvalidUserStyleField', [tag]));
    lines.push(`@${tag} ${value}`);
  }
  const previous = headerPattern.exec(original)?.[1] ?? '';
  const variables = new Set<string>();
  for (const line of entries(previous)) {
    const tag = line.split(/\s/)[0]!;
    if (tag === 'var') variables.add(line.split(/\s+/)[2]!);
    if (!Object.hasOwn(fields, tag) && !['type', 'advanced'].includes(tag))
      lines.push(`@${line}`);
  }
  const quote = (s: string) =>
    `"${s.replaceAll('"', '%22').replaceAll('*/', '*\\/')}"`;
  for (const [key, field] of Object.entries(style.advanced.item)) {
    if (variables.has(key)) continue;
    const prefix = `@advanced ${field.type} ${key} ${quote(field.title)} `;
    if ('default' in field) {
      lines.push(
        prefix +
          (field.type === 'color' ? field.default : quote(field.default)),
      );
      continue;
    }
    lines.push(`${prefix}{`);
    for (const [name, option] of Object.entries(field.option)) {
      if (option.value.includes('EOT;'))
        throw new Error(t('errorAdvancedEndMarker', [key]));
      const value =
        field.type === 'image'
          ? quote(option.value)
          : `<<<EOT\n${option.value.replaceAll('*/', '*\\/')} EOT;`;
      lines.push(`\t${name} ${quote(option.title)} ${value}`);
    }
    lines.push('}');
  }
  return [...lines, '==/UserStyle== */', '', code].join('\n');
}
