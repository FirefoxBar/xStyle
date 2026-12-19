import test from 'node:test';
import assert from 'node:assert/strict';
import { css } from '@codemirror/lang-css';
import { EditorState } from '@codemirror/state';
import { defaults } from '../src/share/core/types';
import { issues, beautify } from '../src/pages/options/editor/tools';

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
