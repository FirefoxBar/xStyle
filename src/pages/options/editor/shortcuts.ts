import type { Settings } from '../../../share/core/types';

export function shortcuts(
  settings: Settings,
  mac = /Mac/.test(navigator.platform),
) {
  const mod = mac ? 'Cmd' : 'Ctrl';
  const map = settings['editor.keyMap'];
  const profile = `${mod}:${map}`;
  const custom = settings['editor.shortcuts'][profile] ?? {};
  const defaults = {
    save: [`${mod}+S`],
    search: [`${mod}+F`],
    editGotoLine: [
      `${mod}+G`,
      ...(map === 'default' ? [`${mod}+J`] : []),
      `${mod}+Alt+G`,
    ],
    undo: [`${mod}+Z`],
    issues: [`${mod}+Shift+M`],
    styleBeautify: [] as string[],
    prevEditor: ['Alt+PageUp'],
    nextEditor: ['Alt+PageDown'],
    ...(map === 'sublime' && {
      selectNextOccurrence: [`${mod}+D`],
      selectLine: [`${mod}+L`],
      copyLineDown: [`${mod}+Shift+D`],
      deleteLine: [`${mod}+Shift+K`],
      toggleBlockComment: [`${mod}+Shift+/`],
    }),
  };
  const rows = Object.entries(defaults).map(([id, original]) => ({
    id: id as keyof typeof defaults,
    original,
    keys: custom[id] ? [custom[id]] : original,
  }));
  return { profile, custom, rows };
}

export type Shortcuts = ReturnType<typeof shortcuts>;
export type Shortcut = Shortcuts['rows'][number];

export function rebind(
  { rows, custom }: Shortcuts,
  action: Shortcut,
  key?: string,
) {
  const keys = key ? [key] : action.original;
  const other = rows.find(
    row => row.id !== action.id && row.keys.some(k => keys.includes(k)),
  );
  if (other) return { conflict: other.id };
  const next = { ...custom };
  if (key && (action.original.length !== 1 || action.original[0] !== key))
    next[action.id] = key;
  else delete next[action.id];
  return { next };
}

type KeyPress = Pick<
  KeyboardEvent,
  | 'key'
  | 'code'
  | 'altKey'
  | 'ctrlKey'
  | 'shiftKey'
  | 'metaKey'
  | 'isComposing'
  | 'getModifierState'
>;

export function shortcutKey(event: KeyPress) {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey } = event;
  if (
    event.isComposing ||
    event.getModifierState('AltGraph') ||
    /^(Control|Alt|AltGraph|Meta|Shift|Dead|Process|Unidentified|Tab|Escape)$/.test(
      key,
    )
  )
    return;
  if (!(ctrlKey || metaKey || altKey || /^F([1-9]|1[0-2])$/.test(key))) return;
  const symbol =
    code === 'Slash' ? '/' : /^Digit\d$/.test(code) ? code.slice(-1) : key;
  const name =
    symbol === ' '
      ? 'Space'
      : symbol.length === 1
        ? symbol.toUpperCase()
        : symbol;
  const combo = [
    ctrlKey && 'Ctrl',
    metaKey && 'Cmd',
    altKey && 'Alt',
    shiftKey && 'Shift',
    name,
  ]
    .filter(Boolean)
    .join('+');
  if (!/^(Ctrl|Cmd)\+[ACVX]$/.test(combo)) return combo;
}
