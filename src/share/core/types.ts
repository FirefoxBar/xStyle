export const properties = {
  urls: 'url',
  urlPrefixes: 'url-prefix',
  domains: 'domain',
  regexps: 'regexp',
  exclude: 'exclude',
} as const;
export type StyleSection = Record<keyof typeof properties, string[]> & {
  code: string;
};
export type AdvancedItem = {
  title: string;
  choice?: string;
  numeric?: {
    type: 'number' | 'range';
    min?: number;
    max?: number;
    step?: number;
    units?: string;
  };
} & (
  | { type: 'color' | 'text'; default: string }
  | {
      type: 'image' | 'dropdown';
      option: Record<string, { title: string; value: string }>;
    }
);
export interface BasicStyle {
  name: string;
  type: 'css' | 'less' | 'sass';
  code: string;
  enabled: boolean;
  sections: StyleSection[];
  advanced: {
    item: Record<string, AdvancedItem>;
    saved: Record<string, string>;
    css?: StyleSection[];
  };
  lastModified: number;
  autoUpdate?: boolean;
  author?: string;
  url?: string;
  updateUrl?: string;
  md5Url?: string;
  originalMd5?: string;
}
export type SavedStyle = BasicStyle & { id: number };

export const defaults = {
  'show-badge': true,
  'auto-update': false,
  disableAll: false,
  'compact-popup': false,
  'only-applies-html': false,
  'manage.sort': 'id',
  'dark-mode': 'auto',
  'editor.lineWrapping': true,
  'editor.tabSize': 4,
  'editor.indentWithTabs': false,
  'editor.smartIndent': true,
  'editor.keyMap': 'default',
  'editor.shortcuts': {} as Record<string, Record<string, string>>,
  'editor.theme': 'default',
  'editor.initAdvanced': 20,
  'editor.lintDelay': 500,
  'editor.fontSize': 16,
  'editor.gt.port': 4001,
};
export type Settings = typeof defaults;
