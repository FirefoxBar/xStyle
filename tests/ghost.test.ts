import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState, Transaction } from '@uiw/react-codemirror';
import {
  discover,
  incoming,
  outgoing,
} from '../src/pages/options/editor/ghost';

test('GhostText 只接受本機協定 1 與有效連接埠', async t => {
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
  await assert.rejects(discover(65536, signal), /連接埠/);
  assert.equal(await discover(4001, signal), 'ws://localhost:4100/');
  fetch.mock.mockImplementation(async () =>
    Response.json({ ProtocolVersion: 2 }),
  );
  await assert.rejects(discover(4001, signal), /GT_fail_version/);
  fetch.mock.mockImplementation(async () =>
    Response.json({ ProtocolVersion: 1, WebSocketPort: '80@example.org' }),
  );
  await assert.rejects(discover(4001, signal), /連接埠/);
});

test('GhostText 同步草稿、UTF-16 多選區與單獨選取訊息，標記外部異動避免回送', () => {
  const initial = EditorState.create({
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const state = initial.update(
    incoming(initial, JSON.stringify({ text: '🎨紅色' })),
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
    text: '🎨紅色',
    selections,
  });
  assert.throws(
    () => incoming(state, '{"selections":[{"start":-1,"end":2}]}'),
    /選取範圍/,
  );
  assert.throws(() => incoming(state, '{"text":42}'), /格式/);
});
