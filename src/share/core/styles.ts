import {
  type BasicStyle,
  properties,
  type SavedStyle,
  type StyleSection,
} from './types';

export function usoKey(key: string) {
  const normalized = key.replace(/[^\w-]+/g, '_');
  return /[^_]/.test(normalized)
    ? normalized
    : `u_${encodeURIComponent(key).replaceAll('%', '')}`;
}

export function prepareInstall(
  style: BasicStyle,
  old?: SavedStyle,
  form: Record<string, string> = {},
) {
  const { item, saved } = style.advanced;
  const values = { ...saved };
  for (const key of Object.keys(item)) {
    const value = old?.advanced.saved[key] ?? form[key];
    if (typeof value === 'string') values[key] = value;
  }
  return {
    ...style,
    name: old?.name ?? style.name,
    enabled: old?.enabled ?? style.enabled,
    autoUpdate: old?.autoUpdate ?? style.autoUpdate,
    advanced: { item, saved: values },
  };
}

export function matchImports(batch: BasicStyle[], styles: SavedStyle[]) {
  if (!batch.length) return [];
  const identity = (s: BasicStyle) => s.url || JSON.stringify([s.name, s.code]);
  const groups = new Map<string, SavedStyle[]>();
  for (const style of styles) {
    const key = identity(style);
    const group = groups.get(key);
    if (group) group.push(style);
    else groups.set(key, [style]);
  }
  // 先保留完全匹配的项，避免同一来源中较早的改版样式抢占其 ID。
  const matches = batch.map(style => {
    const group = groups.get(identity(style));
    if (!group) return undefined;
    const index = group.findIndex(
      old => old.name === style.name && old.code === style.code,
    );
    if (index >= 0) return group.splice(index, 1)[0];
    return undefined;
  });
  return matches.map(
    (match, i) => match ?? groups.get(identity(batch[i]!))?.shift(),
  );
}

export function canStyle(url?: string): url is string {
  return (
    !!url &&
    /^(https?|file):\/\//.test(url) &&
    !/^https?:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore|addons\.mozilla\.org)(?:\/|$)/.test(
      url,
    )
  );
}

export function sectionAppliesToUrl(section: StyleSection, url: string) {
  if (!canStyle(url)) return false;
  const matches = (pattern: string) => new RegExp(`^(?:${pattern})$`).test(url);
  try {
    if (section.exclude.some(matches)) return false;
    const { urls, domains, urlPrefixes, regexps } = section;
    if (
      !urls.length &&
      !domains.length &&
      !urlPrefixes.length &&
      !regexps.length
    )
      return true;
    const host = new URL(url).hostname;
    return (
      urls.includes(url) ||
      urlPrefixes.some(prefix => url.startsWith(prefix)) ||
      domains.some(
        domain =>
          host === domain.toLowerCase() ||
          host.endsWith(`.${domain.toLowerCase()}`),
      ) ||
      regexps.some(matches)
    );
  } catch {
    // 旧数据包含无效的排除条件时，不可扩大适用范围。
    return false;
  }
}

export function applicableCss(style: SavedStyle, url: string) {
  const css = style.sections
    .filter(s => sectionAppliesToUrl(s, url))
    .map(s => s.code)
    .join('\n');
  return /^\s*(@namespace[^;]+;\s*)+$/.test(css) ? '' : css;
}

export function sectionWithDefaults(
  section: Partial<StyleSection>,
): StyleSection {
  return {
    urls: [],
    urlPrefixes: [],
    domains: [],
    regexps: [],
    exclude: [],
    code: '',
    ...section,
  };
}

export function sourceFromSections(sections: StyleSection[]) {
  return sections
    .map(section => {
      const conditions = (
        Object.keys(properties) as (keyof typeof properties)[]
      ).flatMap(
        key =>
          section[key]?.map(
            value => `${properties[key]}(${JSON.stringify(value)})`,
          ) ?? [],
      );
      return conditions.length
        ? `@-moz-document ${conditions.join(', ')} {\n${section.code}\n}`
        : section.code;
    })
    .join('\n\n');
}

export function readStyle(style: SavedStyle): SavedStyle {
  const sections = style.sections.map(sectionWithDefaults);
  return {
    ...style,
    type: style.type || 'css',
    enabled: style.enabled !== false && Number(style.enabled) !== 0,
    lastModified: style.lastModified ?? 0,
    advanced: {
      ...style.advanced,
      item: style.advanced?.item ?? {},
      saved: style.advanced?.saved ?? {},
    },
    code:
      style.code ||
      sourceFromSections(
        style.advanced?.css?.length ? style.advanced.css : sections,
      ),
    sections,
  };
}
