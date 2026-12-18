import postcss from 'postcss';
import createLess from 'less/lib/less/index.js';
import { compileString } from 'sass';
import { sectionWithDefaults, sourceFromSections } from './styles';
import { properties, type AdvancedItem, type BasicStyle, type StyleSection } from './types';

const keys = Object.keys(properties) as (keyof typeof properties)[];
const fields = {
  name: 'name',
  author: 'author',
  homepageURL: 'url',
  updateURL: 'updateUrl',
  md5URL: 'md5Url',
  originalMD5: 'originalMd5',
} as const;

function parseSections(css: string) {
  const sections: StyleSection[] = [];
  let global: StyleSection | undefined;
  for (const node of postcss.parse(css).nodes) {
    if (node.type === 'comment') continue;
    if (node.type !== 'atrule' || node.name.toLowerCase() !== '-moz-document') {
      if (!global) {
        global = sectionWithDefaults({});
        sections.push(global);
      }
      global.code += `${node.toString()}${node.type === 'atrule' && !node.nodes ? ';' : ''}\n`;
      continue;
    }
    global = undefined;
    const section = sectionWithDefaults({ code: postcss.root({ nodes: node.nodes }).toString() });
    let rest = node.params.trim();
    do {
      const match = /^([\w-]+)\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s()'"]+))\s*\)\s*(,|$)/.exec(rest);
      const key = keys.find((k) => properties[k] === match?.[1]);
      if (!match || !key) throw new Error(`無效的樣式範圍：${rest}`);
      const value = (match[2] ?? match[3] ?? match[4]!).replace(/\\(["'\\])/g, '$1');
      if (!value) throw new Error(`缺少樣式範圍：${match[1]}`);
      if (key === 'regexps' || key === 'exclude') new RegExp(value);
      section[key].push(value);
      rest = rest.slice(match[0].length).trim();
      if (match[5] && !rest) throw new Error('缺少樣式範圍');
    } while (rest);
    if (section.code.trim()) sections.push(section);
  }
  if (!sections.length) throw new Error('沒有可套用的樣式');
  return sections;
}

function header(code: string) {
  const match = /^\s*\/\*\s*==UserStyle==([\s\S]*?)==\/UserStyle==\s*\*\//i.exec(code);
  const meta: Partial<BasicStyle> = {};
  const items: Record<string, AdvancedItem> = Object.create(null);
  if (match) {
    for (const entry of match[1]!.split(/^\s*@(?=\w)/m).slice(1)) {
      const key = entry.split(/\s/)[0]!;
      const value = entry.slice(key.length).trim();
      if (Object.hasOwn(fields, key)) meta[fields[key as keyof typeof fields]] = value;
      if (key === 'type' || key === 'preprocessor') {
        if (!['css', 'less', 'sass', 'scss', 'default'].includes(value)) throw new Error(`不支援的格式：${value}`);
        meta.type = value === 'less' ? 'less' : value === 'sass' || value === 'scss' ? 'sass' : 'css';
      }
      if (key !== 'advanced' && key !== 'var') continue;
      const parts = /^(\w+)\s+([\w-]+)\s+"([^"]*)"\s+([\s\S]+)$/.exec(value);
      if (!parts) throw new Error(`無效的進階選項：${value}`);
      const [, type, name, label, raw] = parts as unknown as [string, string, string, string, string];
      const title = label.replaceAll('%22', '"');
      if (type === 'text' || type === 'color') {
        items[name] = { type, title, default: raw.replace(/^"|"$/g, '').replaceAll('%22', '"') };
      } else if (type === 'dropdown' || type === 'image') {
        const option: Record<string, { title: string; value: string }> = Object.create(null);
        for (const m of raw.matchAll(/([\w-]+)\s+"([^"]*)"\s+(?:"([^"]*)"|<<<EOT\s*([\s\S]*?)\s*EOT;)/g)) {
          option[m[1]!] = { title: m[2]!.replaceAll('%22', '"'), value: (m[3] ?? m[4]!).replaceAll('*\\/', '*/') };
        }
        if (!Object.keys(option).length) throw new Error(`缺少進階選項：${name}`);
        items[name] = { type, title, option };
      } else throw new Error(`不支援的進階選項：${type}`);
    }
  }
  return { meta, items, body: code.slice(match?.[0].length ?? 0) };
}

export async function compile(code: string, options: Partial<BasicStyle> = {}): Promise<BasicStyle> {
  const { meta, items, body } = header(code);
  const item = Object.keys(items).length ? items : (options.advanced?.item ?? {});
  const saved = { ...options.advanced?.saved };
  const values = new Map<string, string>();
  for (const [key, field] of Object.entries(item)) {
    const preferred = Object.hasOwn(saved, key) ? saved[key] : undefined;
    if ('default' in field) {
      saved[key] = preferred ?? field.default;
      values.set(key, saved[key]);
    } else {
      const selected =
        preferred !== undefined && (Object.hasOwn(field.option, preferred) || field.type === 'image')
          ? preferred
          : Object.keys(field.option)[0];
      if (!selected) throw new Error(`缺少進階選項：${key}`);
      saved[key] = selected;
      values.set(key, Object.hasOwn(field.option, selected) ? field.option[selected]!.value : selected);
    }
  }
  const expand = (text: string, path: string[]): string =>
    text.replace(/\/\*\[\[([\w-]+)\]\]\*\//g, (token, key) => {
      if (path.includes(key)) throw new Error(`進階選項循環引用：${key}`);
      return values.has(key) ? expand(values.get(key)!, [...path, key]) : token;
    });
  let css = expand(body, []);
  const type = meta.type ?? options.type ?? 'css';
  if (type !== 'css' && /@(?:import|plugin|use|forward)\b|`/i.test(css)) throw new Error('不支援外部匯入或腳本');
  if (type === 'less') {
    const less = createLess();
    // 核心需要載入器建構式，但不提供任何外部檔案或外掛載入方法。
    Object.assign(less, { PluginLoader: class {} });
    css = (await less.render(css, { javascriptEnabled: false })).css;
  }
  if (type === 'sass') css = compileString(css).css;
  return {
    name: '',
    enabled: true,
    ...meta,
    ...options,
    type,
    code,
    lastModified: Date.now(),
    advanced: { item, saved },
    sections: parseSections(css),
  };
}

export async function parseStyleJSON(input: unknown, saved?: Record<string, string>) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('無效的樣式 JSON');
  const data = { ...input } as Partial<BasicStyle> & { id?: number };
  delete data.id;
  if (data.type && !['css', 'less', 'sass'].includes(data.type)) throw new Error(`不支援的格式：${data.type}`);
  for (const key of [...Object.values(fields), 'code'] as const) {
    if (data[key] != null && typeof data[key] !== 'string') throw new Error(`無效的欄位：${key}`);
  }
  const source = data.advanced?.css?.length ? data.advanced.css : data.sections;
  if (
    !data.code &&
    (!Array.isArray(source) ||
      source.some(
        (section) =>
          typeof section.code !== 'string' ||
          Object.keys(section).some((k) => k !== 'code' && !Object.hasOwn(properties, k)) ||
          keys.some(
            (k) =>
              section[k] != null && (!Array.isArray(section[k]) || section[k].some((v) => typeof v !== 'string' || !v)),
          ),
      ))
  ) {
    throw new Error('無效的樣式片段');
  }
  const advanced = { item: data.advanced?.item ?? {}, saved: saved ?? data.advanced?.saved ?? {} };
  const result = await compile(data.code || sourceFromSections(source!), {
    ...data,
    advanced,
    enabled: data.enabled === undefined || !!data.enabled,
  });
  if (!result.name?.trim()) throw new Error('缺少樣式名稱');
  if (typeof data.lastModified === 'number') result.lastModified = data.lastModified;
  return result;
}
