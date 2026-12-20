import createLess from 'less/lib/less/index.js';
import postcss from 'postcss';
import { compileString } from 'sass';
import { createParser } from 'usercss-meta';
import { t } from './i18n';
import { sectionWithDefaults, sourceFromSections } from './styles';
import {
  type AdvancedItem,
  type BasicStyle,
  properties,
  type StyleSection,
} from './types';
import { entries, fields, headerPattern } from './userstyle';

const keys = Object.keys(properties) as (keyof typeof properties)[];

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
    const section = sectionWithDefaults({
      code: postcss.root({ nodes: node.nodes }).toString(),
    });
    let rest = node.params.trim();
    do {
      const match =
        /^([\w-]+)\s*\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s()'"]+))\s*\)\s*(?:,|$)/.exec(
          rest,
        );
      const key = keys.find(k => properties[k] === match?.[1]);
      if (!match || !key) throw new Error(t('errorInvalidScope', [rest]));
      const value = (match[2] ?? match[3] ?? match[4]!).replace(
        /\\(["'\\])/g,
        '$1',
      );
      if (!value) throw new Error(t('errorMissingScope', [match[1] ?? '']));
      if (key === 'regexps' || key === 'exclude') new RegExp(value);
      section[key].push(value);
      rest = rest.slice(match[0].length).trim();
    } while (rest);
    if (section.code.trim()) sections.push(section);
  }
  if (!sections.length) throw new Error(t('errorNoApplicableStyle'));
  return sections;
}

function header(code: string) {
  const match = headerPattern.exec(code);
  const meta: Partial<BasicStyle> = {};
  const items: Record<string, AdvancedItem> = Object.create(null);
  const variables = new Set<string>();
  let processor = 'default';
  if (match) {
    const unquote = (s: string) =>
      s.replaceAll('%22', '"').replaceAll('*\\/', '*/');
    for (const entry of entries(match[1]!)) {
      const key = entry.split(/\s/)[0]!;
      const value = entry.slice(key.length).trim();
      if (Object.hasOwn(fields, key))
        meta[fields[key as keyof typeof fields]] = value;
      if (key === 'type' || key === 'preprocessor') {
        if (!['css', 'less', 'sass', 'scss', 'default', 'uso'].includes(value))
          throw new Error(t('errorUnsupportedFormat', [value]));
        processor = value;
        meta.type =
          value === 'less'
            ? 'less'
            : value === 'sass' || value === 'scss'
              ? 'sass'
              : 'css';
      }
      if (key === 'var') {
        const { metadata } = createParser({ mandatoryKeys: [] }).parse(
          `/* ==UserStyle==\n@${entry}\n==/UserStyle== */`,
        );
        const field = Object.values(metadata.vars ?? {})[0];
        if (!field) throw new Error(t('errorInvalidUserCSSVar', [value]));
        const { name, label: title, type, min, max, step, units } = field;
        const initial = String(field.default);
        variables.add(name);
        if (type === 'checkbox')
          items[name] = {
            type: 'dropdown',
            title,
            choice: initial,
            option: {
              0: { title: '0', value: '0' },
              1: { title: '1', value: '1' },
            },
          };
        else if (field.options)
          items[name] = {
            type: 'dropdown',
            title,
            choice: initial,
            option: Object.fromEntries(
              field.options.map(o => [
                o.name,
                { title: o.label, value: o.value },
              ]),
            ),
          };
        else if (type === 'number' || type === 'range')
          items[name] = {
            type: 'text',
            title,
            default: initial,
            numeric: { type, min, max, step, units },
          };
        else if (type === 'color' || type === 'text')
          items[name] = { type, title, default: initial };
        else throw new Error(t('errorUnsupportedUserCSSVar', [type]));
        continue;
      }
      if (key !== 'advanced') continue;
      const parts = /^(\w+)\s+([\w-]+)\s+"([^"]*)"\s+([\s\S]+)$/.exec(value);
      if (!parts) throw new Error(t('errorInvalidAdvanced', [value]));
      const [, type, name, label, raw] = parts as unknown as [
        string,
        string,
        string,
        string,
        string,
      ];
      const title = unquote(label);
      if (type === 'text' || type === 'color') {
        items[name] = {
          type,
          title,
          default: unquote(raw.replace(/^"|"$/g, '')),
        };
      } else if (type === 'dropdown' || type === 'image') {
        const option: Record<string, { title: string; value: string }> =
          Object.create(null);
        for (const m of raw.matchAll(
          /([\w-]+)\s+"([^"]*)"\s+(?:"([^"]*)"|<<<EOT\s*([\s\S]*?)\s*EOT;)/g,
        )) {
          option[m[1]!] = {
            title: unquote(m[2]!),
            value:
              m[3] != null ? unquote(m[3]) : m[4]!.replaceAll('*\\/', '*/'),
          };
        }
        if (!Object.keys(option).length)
          throw new Error(t('errorMissingAdvanced', [name]));
        items[name] = { type, title, option };
      } else throw new Error(t('errorUnsupportedAdvanced', [type]));
    }
  }
  return {
    meta,
    items,
    variables,
    processor,
    body: code.slice(match?.[0].length ?? 0),
  };
}

export async function compile(
  code: string,
  options: Partial<BasicStyle> = {},
): Promise<BasicStyle> {
  const { meta, items, variables, processor, body } = header(code);
  const item = Object.keys(items).length
    ? items
    : (options.advanced?.item ?? {});
  const previous = options.advanced?.saved ?? {};
  const saved: Record<string, string> = {};
  const values = new Map<string, string>();
  for (const [key, field] of Object.entries(item)) {
    const preferred = Object.hasOwn(previous, key) ? previous[key] : undefined;
    if ('default' in field) {
      saved[key] = preferred ?? field.default;
      if (field.numeric) {
        const { min, max, units } = field.numeric;
        const number = Number(saved[key]);
        if (
          !Number.isFinite(number) ||
          (min != null && number < min) ||
          (max != null && number > max)
        )
          throw new Error(t('errorNumericRange', [key]));
        values.set(key, `${number}${units ?? ''}`);
      } else values.set(key, saved[key]);
    } else {
      const selected =
        preferred !== undefined &&
        (Object.hasOwn(field.option, preferred) || field.type === 'image')
          ? preferred
          : (field.choice ?? Object.keys(field.option)[0]);
      if (!selected) throw new Error(t('errorMissingAdvanced', [key]));
      saved[key] = selected;
      values.set(
        key,
        Object.hasOwn(field.option, selected)
          ? field.option[selected]!.value
          : selected,
      );
    }
  }
  const expand = (text: string, path: string[]): string =>
    text.replace(/\/\*\[\[([\w-]+)\]\]\*\//g, (token, key) => {
      if (path.includes(key)) throw new Error(t('errorAdvancedCycle', [key]));
      return values.has(key) ? expand(values.get(key)!, [...path, key]) : token;
    });
  let css = expand(body, []);
  const type = meta.type ?? options.type ?? 'css';
  const declarations = Array.from(
    variables,
    key =>
      `${type === 'less' ? '@' : type === 'sass' ? '$' : '--'}${key}: ${values.get(key)};`,
  ).join('\n');
  if (type !== 'css' && declarations) css = `${declarations}\n${css}`;
  if (type !== 'css' && /@(?:import|plugin|use|forward)\b|`/i.test(css))
    throw new Error(t('errorUnsupportedExternalImport'));
  if (type === 'less') {
    const less = createLess();
    // 核心需要加载器的构造函数，但不提供任何外部文件或插件加载方法。
    Object.assign(less, { PluginLoader: class {} });
    css = (await less.render(css, { javascriptEnabled: false })).css;
  }
  if (type === 'sass') css = compileString(css).css;
  const sections = parseSections(css);
  if (type === 'css' && processor !== 'uso' && declarations) {
    for (const section of sections)
      section.code = `:root {\n${declarations}\n}\n${section.code}`;
  }
  return {
    name: '',
    enabled: true,
    ...meta,
    ...options,
    type,
    code,
    lastModified: Date.now(),
    advanced: { item, saved },
    sections,
  };
}

export async function parseStyleJSON(
  input: unknown,
  saved?: Record<string, string>,
) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error(t('errorInvalidStyleJson'));
  const data = { ...input } as Partial<BasicStyle> & {
    id?: number;
    sourceCode?: string;
    customName?: string;
    usercssData?: { vars?: Record<string, { value: unknown }> };
    exclusions?: string[];
    inclusions?: string[];
  };
  if (data.exclusions?.length || data.inclusions?.length)
    throw new Error(t('errorStylusRestriction', [String(data.name ?? '')]));
  if (data.sourceCode) {
    data.code = data.sourceCode;
    saved ??= Object.fromEntries(
      Object.entries(data.usercssData?.vars ?? {})
        .filter(([, v]) => v.value != null)
        .map(([name, v]) => [name, String(v.value)]),
    );
    delete data.sourceCode;
    delete data.usercssData;
  }
  if (data.customName) data.name = data.customName;
  delete data.customName;
  delete data.id;
  if (data.type && !['css', 'less', 'sass'].includes(data.type))
    throw new Error(t('errorUnsupportedFormat', [data.type]));
  for (const key of [...Object.values(fields), 'code'] as const) {
    if (data[key] != null && typeof data[key] !== 'string')
      throw new Error(t('errorInvalidField', [key]));
  }
  const source = data.advanced?.css?.length ? data.advanced.css : data.sections;
  if (
    !data.code &&
    (!Array.isArray(source) ||
      source.some(
        section =>
          typeof section.code !== 'string' ||
          Object.keys(section).some(
            k => k !== 'code' && !Object.hasOwn(properties, k),
          ) ||
          keys.some(
            k =>
              section[k] != null &&
              (!Array.isArray(section[k]) ||
                section[k].some(v => typeof v !== 'string' || !v)),
          ),
      ))
  ) {
    throw new Error(t('errorInvalidStyleFragment'));
  }
  const advanced = {
    item: data.advanced?.item ?? {},
    saved: saved ?? data.advanced?.saved ?? {},
  };
  const result = await compile(data.code || sourceFromSections(source!), {
    ...data,
    advanced,
    enabled: data.enabled === undefined || !!data.enabled,
  });
  if (!result.name?.trim()) throw new Error(t('errorMissingStyleName'));
  if (typeof data.lastModified === 'number')
    result.lastModified = data.lastModified;
  return result;
}
