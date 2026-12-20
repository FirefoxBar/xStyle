import assert from 'node:assert/strict';
import test from 'node:test';
import { CompletionContext } from '@codemirror/autocomplete';
import { css } from '@codemirror/lang-css';
import { highlightingFor } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { expandHex } from '../src/pages/options/editor/colors';
import { palettes } from '../src/pages/options/editor/palettes';
import {
  rebind,
  shortcutKey,
  shortcuts,
} from '../src/pages/options/editor/shortcuts';
import { editorTheme } from '../src/pages/options/editor/theme';
import {
  beautify,
  completions,
  issues,
  ruleChange,
} from '../src/pages/options/editor/tools';
import { formatColor, parseColor } from '../src/share/core/color';
import { selectorFor } from '../src/share/core/picker';
import { defaults } from '../src/share/core/types';

test('範圍工具只包住選取文字，元素規則附加至末端並定位在宣告內', () => {
  const state = EditorState.create({
    doc: 'p{}a{}',
    selection: { anchor: 3, head: 6 },
  });
  const scope = { kind: 'domain', value: 'site.example' } as const;
  const wrapped = state.update(ruleChange(state, scope)).state;
  assert.equal(
    wrapped.doc.toString(),
    'p{}@-moz-document domain("site.example") {\n  a{}\n}',
  );
  const picked = state.update(ruleChange(state, scope, '#main')).state;
  assert.match(
    picked.doc.toString(),
    /^p\{\}a\{\}\n\n@-moz-document domain\("site.example"\)/,
  );
  assert.equal(picked.sliceDoc(picked.selection.main.head), '\n  }\n}');
  assert.doesNotMatch(
    state.update(ruleChange(state, undefined, '#main')).state.doc.toString(),
    /@-moz-document/,
  );
});

test('元素選取器遇到重複節點，改以唯一上層及子節點位置定位', () => {
  const target = {
    localName: 'button',
    classList: [],
    id: '',
    parentElement: {
      localName: 'main',
      id: 'app',
      classList: [],
      children: [] as unknown[],
    },
  };
  target.parentElement.children.push({}, target);
  Object.assign(globalThis, {
    CSS: { escape: (s: string) => s },
    document: {
      querySelectorAll: (s: string) =>
        s === '#app > button:nth-child(2)' ? [target] : [{}, target],
    },
  });
  try {
    assert.equal(
      selectorFor(target as unknown as Element),
      '#app > button:nth-child(2)',
    );
  } finally {
    Reflect.deleteProperty(globalThis, 'document');
    Reflect.deleteProperty(globalThis, 'CSS');
  }
});

test('變數補全、片段、短色碼與瀏覽器相容性警告', () => {
  assert.equal(expandHex('#f0a8'), '#ff00aa88');
  assert.equal(expandHex('#12345678'), '#12345678');
  const state = EditorState.create({
    doc: ':root{--brand:red}a{bad:value;color:br}',
    extensions: css(),
  });
  const list = completions(
    new CompletionContext(state, state.doc.length - 1, true),
  )!;
  assert.equal(
    list.options.find(o => o.label === '--brand')?.apply,
    'var(--brand)',
  );
  assert.ok(list.options.some(o => o.label === '@-moz-document'));
  Object.assign(globalThis, {
    CSS: { supports: (name: string) => name !== 'bad' },
  });
  try {
    const problems = issues(state, 'error', 'unsupported');
    assert.equal(problems.length, 1);
    assert.equal(problems[0]?.severity, 'warning');
    assert.match(problems[0]!.message, /bad: value/);
  } finally {
    Reflect.deleteProperty(globalThis, 'CSS');
  }
});

test('快捷鍵依平台及鍵盤配置分開，改鍵或重設都會檢查衝突', () => {
  const base = shortcuts(defaults, false);
  const row = (id: string, bindings = base) =>
    bindings.rows.find(item => item.id === id)!;
  assert.deepEqual(row('styleBeautify').keys, []);
  assert.equal(
    rebind(base, row('styleBeautify'), 'Ctrl+J').conflict,
    'editGotoLine',
  );
  const custom = rebind(base, row('editGotoLine'), 'F6').next!;
  const settings = {
    ...defaults,
    'editor.shortcuts': { [base.profile]: custom },
  };
  const changed = shortcuts(settings, false);
  assert.deepEqual(row('editGotoLine', changed).keys, ['F6']);
  assert.equal(rebind(changed, row('save'), 'F6').conflict, 'editGotoLine');
  assert.deepEqual(rebind(changed, row('editGotoLine')).next, {});
  const reassigned = rebind(changed, row('styleBeautify'), 'Ctrl+J').next!;
  const current = shortcuts(
    { ...defaults, 'editor.shortcuts': { [base.profile]: reassigned } },
    false,
  );
  assert.equal(rebind(current, row('editGotoLine')).conflict, 'styleBeautify');
  assert.deepEqual(row('styleBeautify', current).keys, ['Ctrl+J']);
  assert.deepEqual(row('editGotoLine', shortcuts(settings, true)).keys, [
    'Cmd+G',
    'Cmd+J',
    'Cmd+Alt+G',
  ]);
  const sublime = shortcuts({ ...settings, 'editor.keyMap': 'sublime' }, false);
  assert.deepEqual(row('editGotoLine', sublime).keys, ['Ctrl+G', 'Ctrl+Alt+G']);
  assert.equal(
    rebind(sublime, row('save'), 'Ctrl+Shift+D').conflict,
    'copyLineDown',
  );
  assert.deepEqual(defaults['editor.shortcuts'], {});
});

test('錄製與執行使用相同按鍵名稱，保留一般輸入、剪貼簿與鍵盤導覽', () => {
  const event = {
    key: 's',
    code: 'KeyS',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    getModifierState: () => false,
  };
  assert.equal(shortcutKey(event), 'Ctrl+S');
  assert.equal(
    shortcutKey({ ...event, ctrlKey: false, metaKey: true }),
    'Cmd+S',
  );
  assert.equal(
    shortcutKey({ ...event, key: '?', code: 'Slash', shiftKey: true }),
    'Ctrl+Shift+/',
  );
  assert.equal(
    shortcutKey({ ...event, key: 'F6', code: 'F6', ctrlKey: false }),
    'F6',
  );
  for (const key of ['Control', 'Escape', 'Tab', 'v', 'x', 'c', 'a'])
    assert.equal(shortcutKey({ ...event, key }), undefined);
  assert.equal(shortcutKey({ ...event, ctrlKey: false }), undefined);
  assert.equal(shortcutKey({ ...event, isComposing: true }), undefined);
  assert.equal(
    shortcutKey({ ...event, getModifierState: () => true }),
    undefined,
  );
});

test('編輯器沿用舊主題，僅預設和未知值跟隨介面', () => {
  for (const dark of [true, false]) {
    assert.equal(
      editorTheme(defaults['editor.theme'], dark),
      dark ? 'dark' : 'light',
    );
    assert.equal(editorTheme('unknown', dark), dark ? 'dark' : 'light');
    assert.equal(editorTheme('light', dark), 'light');
    assert.equal(editorTheme('dark', dark), 'dark');
  }
  const ids = new Set<string>();
  for (const [scheme, themes] of Object.entries(palettes)) {
    for (const [id] of themes) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
      const theme = editorTheme(id, scheme !== 'dark');
      assert.ok(typeof theme !== 'string');
      const state = EditorState.create({ extensions: [css(), theme] });
      assert.equal(state.facet(EditorView.darkTheme), scheme === 'dark', id);
      const classes = [
        tags.className,
        tags.propertyName,
        tags.keyword,
        tags.string,
        tags.number,
        tags.comment,
      ].map(tag => highlightingFor(state, [tag]));
      assert.ok(classes.every(Boolean), id);
      assert.notEqual(classes[0], classes[1], id);
    }
  }
  for (const id of [
    'monokai',
    'solarized',
    'tomorrow-night-eighties',
    'the-matrix',
    'zenburn',
  ])
    assert.ok(ids.has(id));
});

test('解析並保留 rgb/rgba 及 hex 色值寫法', () => {
  assert.deepEqual(parseColor('#abc'), { hex: '#aabbcc', style: 'hex' });
  assert.deepEqual(parseColor('#aabbcc80'), {
    hex: '#aabbcc80',
    style: 'hex',
  });
  assert.deepEqual(parseColor('rgb(255, 0, 0)'), {
    hex: '#ff0000',
    style: 'rgb',
  });
  assert.deepEqual(parseColor('rgba(10, 20, 30, 0.5)'), {
    hex: '#0a141e80',
    style: 'rgba',
  });
  assert.deepEqual(parseColor('rgb(100% 0% 0% / 50%)'), {
    hex: '#ff000080',
    style: 'rgb',
  });
  assert.equal(parseColor('var(--accent)'), undefined);
  assert.equal(parseColor('rgb(1, 2)'), undefined);
  assert.equal(formatColor('#ff0000', 'rgb'), 'rgb(255, 0, 0)');
  assert.equal(formatColor('#ff000080', 'rgb'), 'rgba(255, 0, 0, 0.5)');
  assert.equal(formatColor('#0a141e', 'rgba'), 'rgba(10, 20, 30, 1)');
  assert.equal(formatColor('#aabbcc80', 'hex'), '#aabbcc80');
});

test('語法檢查略過合法的網址參數，仍回報區塊內錯誤的位置', () => {
  const check = (doc: string) =>
    issues(EditorState.create({ doc, extensions: [css()] }), '問題');
  const start = '@-moz-document domain("example.com") {\n';
  assert.deepEqual(check(`${start}body{color:red}}`), []);
  assert.match(check(`${start}body{color:red`)[0]!.message, /2:/);
});

test('三種格式美化保留樣式範圍及進階選項', async () => {
  for (const type of ['css', 'less', 'sass'] as const) {
    const result = await beautify(
      '@-moz-document domain("example.com"){body{color:/*[[accent]]*/}}',
      type,
      defaults,
    );
    assert.ok(
      result.includes('@-moz-document domain("example.com") {\n    body'),
    );
    assert.ok(result.includes('/*[[accent]]*/'));
  }
});
