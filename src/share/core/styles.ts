import { properties, type BasicStyle, type SavedStyle, type StyleSection } from './types';

export function identity(s: BasicStyle) {
  return s.url || JSON.stringify([s.name, s.code]);
}

export function canStyle(url?: string): url is string {
  return (
    !!url &&
    /^(https?|file):\/\//.test(url) &&
    !/^https?:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore|addons\.mozilla\.org)(?:\/|$)/.test(url)
  );
}

export function sectionAppliesToUrl(section: StyleSection, url: string) {
  if (!canStyle(url)) return false;
  const matches = (pattern: string) => new RegExp(`^(?:${pattern})$`).test(url);
  try {
    if (section.exclude.some(matches)) return false;
    const { urls, domains, urlPrefixes, regexps } = section;
    if (!urls.length && !domains.length && !urlPrefixes.length && !regexps.length) return true;
    const host = new URL(url).hostname;
    return (
      urls.includes(url) ||
      urlPrefixes.some((prefix) => url.startsWith(prefix)) ||
      domains.some((domain) => host === domain.toLowerCase() || host.endsWith(`.${domain.toLowerCase()}`)) ||
      regexps.some(matches)
    );
  } catch {
    // 舊資料含無效的排除條件時，不可擴大適用範圍。
    return false;
  }
}

export function applicableCss(style: SavedStyle, url: string) {
  const css = style.sections
    .filter((s) => sectionAppliesToUrl(s, url))
    .map((s) => s.code)
    .join('\n');
  return /^\s*(@namespace[^;]+;\s*)+$/.test(css) ? '' : css;
}

export function sectionWithDefaults(section: Partial<StyleSection>): StyleSection {
  return { urls: [], urlPrefixes: [], domains: [], regexps: [], exclude: [], code: '', ...section };
}

export function sourceFromSections(sections: StyleSection[]) {
  return sections
    .map((section) => {
      const conditions = (Object.keys(properties) as (keyof typeof properties)[]).flatMap(
        (key) => section[key]?.map((value) => `${properties[key]}(${JSON.stringify(value)})`) ?? [],
      );
      return conditions.length ? `@-moz-document ${conditions.join(', ')} {\n${section.code}\n}` : section.code;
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
    advanced: { ...style.advanced, item: style.advanced?.item ?? {}, saved: style.advanced?.saved ?? {} },
    code: style.code || sourceFromSections(style.advanced?.css?.length ? style.advanced.css : sections),
    sections,
  };
}
