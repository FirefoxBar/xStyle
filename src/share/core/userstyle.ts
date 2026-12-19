import { md5 } from '@noble/hashes/legacy.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { BasicStyle } from './types';

export const headerPattern = /^\s*\/\*\s*==UserStyle==([\s\S]*?)==\/UserStyle==\s*\*\/(?:\r?\n){0,2}/i;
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
  return result.map((entry) => entry.trim());
}

export function userStyle(style: BasicStyle, original = style.code, exporting = true) {
  const code = style.code.replace(headerPattern, '');
  const lines = ['/* ==UserStyle==', `@type ${style.type}`];
  const meta = { ...style };
  if (exporting) {
    // 沿用舊版的更新識別值，不用作簽章或完整性驗證。
    meta.originalMd5 ||= bytesToHex(md5(utf8ToBytes(code)));
    meta.url ||= `https://ext.firefoxcn.net/xstyle/md5namespace/${meta.originalMd5}`;
  }
  for (const [tag, key] of Object.entries(fields)) {
    const value = meta[key];
    if (!value) continue;
    if (/[\r\n]|\*\//.test(value)) throw new Error(`無效的 UserStyle 欄位：${tag}`);
    lines.push(`@${tag} ${value}`);
  }
  const previous = headerPattern.exec(original)?.[1] ?? '';
  for (const line of entries(previous)) {
    const tag = line.split(/\s/)[0]!;
    if (!Object.hasOwn(fields, tag) && !['type', 'preprocessor', 'advanced', 'var'].includes(tag))
      lines.push(`@${line}`);
  }
  const quote = (s: string) => `"${s.replaceAll('"', '%22').replaceAll('*/', '*\\/')}"`;
  for (const [key, field] of Object.entries(style.advanced.item)) {
    const prefix = `@advanced ${field.type} ${key} ${quote(field.title)} `;
    if ('default' in field) {
      lines.push(prefix + (field.type === 'color' ? field.default : quote(field.default)));
      continue;
    }
    lines.push(prefix + '{');
    for (const [name, option] of Object.entries(field.option)) {
      if (option.value.includes('EOT;')) throw new Error(`進階選項 ${key} 的內容包含結束標記 EOT;`);
      const value =
        field.type === 'image' ? quote(option.value) : `<<<EOT\n${option.value.replaceAll('*/', '*\\/')} EOT;`;
      lines.push(`\t${name} ${quote(option.title)} ${value}`);
    }
    lines.push('}');
  }
  return [...lines, '==/UserStyle== */', '', code].join('\n');
}
