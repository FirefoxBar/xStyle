import test from 'node:test';
import assert from 'node:assert/strict';
import { css } from '@codemirror/lang-css';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { highlightingFor } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { defaults } from '../src/share/core/types';
import { palettes } from '../src/pages/options/editor/palettes';
import { editorTheme } from '../src/pages/options/editor/theme';
import { issues, beautify } from '../src/pages/options/editor/tools';

test('編輯器沿用舊主題，僅預設和未知值跟隨介面', () => {
  for (const dark of [true, false]) {
    assert.equal(editorTheme(defaults['editor.theme'], dark), dark ? 'dark' : 'light');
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
      const classes = [tags.className, tags.propertyName, tags.keyword, tags.string, tags.number, tags.comment].map(
        (tag) => highlightingFor(state, [tag]),
      );
      assert.ok(classes.every(Boolean), id);
      assert.notEqual(classes[0], classes[1], id);
    }
  }
  for (const id of ['monokai', 'solarized', 'tomorrow-night-eighties', 'the-matrix', 'zenburn']) assert.ok(ids.has(id));
});

test('語法檢查略過合法的網址參數，仍回報區塊內錯誤的位置', () => {
  const check = (doc: string) => issues(EditorState.create({ doc, extensions: [css()] }), '問題');
  const start = '@-moz-document domain("example.com") {\n';
  assert.deepEqual(check(start + 'body{color:red}}'), []);
  assert.match(check(start + 'body{color:red')[0]!.message, /2:/);
});

test('三種格式美化保留樣式範圍及進階選項', async () => {
  for (const type of ['css', 'less', 'sass'] as const) {
    const result = await beautify('@-moz-document domain("example.com"){body{color:/*[[accent]]*/}}', type, defaults);
    assert.ok(result.includes('@-moz-document domain("example.com") {\n    body'));
    assert.ok(result.includes('/*[[accent]]*/'));
  }
});
