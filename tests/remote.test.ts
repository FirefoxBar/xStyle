import test from 'node:test';
import assert from 'node:assert/strict';
import { download, installPage, remoteUrl } from '../src/pages/background/core/remote';

test('安裝頁限制來源，解析相對網址並拒絕非 HTTP 下載與內嵌帳密', () => {
  assert.throws(() => installPage({ code: 'a' }, 'https://evilgithub.io/'));
  assert.throws(() => remoteUrl('file:///a'));
  assert.throws(() => remoteUrl('https://user:pass@site.example/'));
  const page = installPage({ code: '../a.css', name: '&action=add' }, 'https://a.github.io/demo/');
  const query = new URL(page, 'https://example.org').searchParams;
  assert.equal(query.get('code'), 'https://a.github.io/a.css');
  assert.deepEqual(query.getAll('action'), ['install']);
});

test('下載更新保留名稱、設定和來源，未變動時略過，拒絕錯誤回應', async () => {
  const source = { code: 'https://example.org/test.css', md5Url: 'https://example.org/md5' };
  const first = await download(source, async (url) => (url === source.code ? 'body{color:red}' : 'one'));
  const old = { ...first!, id: 4, name: '原名', enabled: false, autoUpdate: true };
  old.advanced.saved.c = 'green';
  assert.equal(await download(source, async () => 'one', old), undefined);
  const code = '/* ==UserStyle==\n@advanced color c "Color" red\n==/UserStyle== */body{color:/*[[c]]*/}';
  const next = await download(source, async (url) => (url === source.code ? code : 'two'), old);
  assert.equal(next?.name, '原名');
  assert.equal(next?.enabled, false);
  assert.equal(next?.autoUpdate, true);
  assert.equal(next?.updateUrl, source.code);
  assert.match(next!.sections[0]!.code, /green/);
  await assert.rejects(download(source, async () => '<html>', old));
  assert.equal(old.code, 'body{color:red}');
});
