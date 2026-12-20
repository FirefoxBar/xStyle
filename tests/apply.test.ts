import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcile } from '../src/pages/background/core/apply';
import { compile } from '../src/share/core/compiler';
import type { Applied } from '../src/share/pages/api';

test('重新计算时不重复注入，替换时移除确切旧值，中途失败可继续', async () => {
  const url = 'https://example.org/';
  const style = { ...(await compile('body{color:red}')), id: 1 };
  const applied: Applied[] = [];
  const calls: string[] = [];
  const change = async (method: string, sheet: Applied) => {
    calls.push(method + sheet.css);
  };
  await reconcile(applied, [style], url, change);
  await reconcile(applied, [style], url, change);
  assert.equal(calls.length, 1);
  const next = { ...style, id: 2 };
  const result = await reconcile(
    applied,
    [next],
    url,
    async (method, sheet) => {
      if (method === 'insertCSS') throw new Error('拒绝授权');
      await change(method, sheet);
    },
  );
  assert.match(result.error!, /拒绝授权/);
  assert.equal(calls[1], calls[0]!.replace('insertCSS', 'removeCSS'));
  assert.equal(applied.length, 0);
  await reconcile(applied, [next], url, change);
  assert.equal(applied[0]!.id, 2);
  await reconcile(applied, [], url, change);
  assert.equal(applied.length, 0);
});
