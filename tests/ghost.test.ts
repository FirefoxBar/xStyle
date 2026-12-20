import assert from 'node:assert/strict';
import test from 'node:test';
import './i18n';
import { EditorState, Transaction } from '@uiw/react-codemirror';
import {
  discover,
  incoming,
  outgoing,
} from '../src/pages/options/editor/ghost';

test('GhostText 只接受本机协议 1 与有效端口', async t => {
  const signal = new AbortController().signal;
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init: RequestInit) => {
      assert.equal(url, 'http://localhost:4001/');
      assert.equal(init.redirect, 'error');
      return Response.json({ ProtocolVersion: 1, WebSocketPort: 4100 });
    },
  );
  await assert.rejects(discover(65536, signal), /端口/);
  assert.equal(await discover(4001, signal), 'ws://localhost:4100/');
  fetch.mock.mockImplementation(async () =>
    Response.json({ ProtocolVersion: 2 }),
  );
  await assert.rejects(discover(4001, signal), /GT_fail_version/);
  fetch.mock.mockImplementation(async () =>
    Response.json({ ProtocolVersion: 1, WebSocketPort: '80@example.org' }),
  );
  await assert.rejects(discover(4001, signal), /端口/);
});

test('GhostText 同步草稿、UTF-16 多选区和单个选区消息，标记外部变更以避免回传', () => {
  const initial = EditorState.create({
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const state = initial.update(
    incoming(initial, JSON.stringify({ text: '🎨红色' })),
  ).state;
  const selections = [
    { start: 0, end: 2 },
    { start: 3, end: 4 },
  ];
  const tr = state.update(incoming(state, JSON.stringify({ selections })));
  assert.equal(tr.annotation(Transaction.remote), true);
  assert.deepEqual(JSON.parse(outgoing(tr.state, '草稿', 'css')), {
    title: '草稿',
    syntax: 'css',
    url: 'xstyle',
    text: '🎨红色',
    selections,
  });
  assert.throws(
    () => incoming(state, '{"selections":[{"start":-1,"end":2}]}'),
    /选区/,
  );
  assert.throws(() => incoming(state, '{"text":42}'), /格式/);
});
