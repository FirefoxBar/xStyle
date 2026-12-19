import assert from 'node:assert/strict';
import test from 'node:test';
import {
  download,
  installPage,
  remoteUrl,
} from '../src/pages/background/core/remote';
import { parseStyleJSON } from '../src/share/core/compiler';
import { prepareInstall, usoKey } from '../src/share/core/styles';

test('安裝頁限制來源，解析相對網址並拒絕非 HTTP 下載與內嵌帳密', () => {
  assert.throws(() => installPage({ code: 'a' }, 'https://evilgithub.io/'));
  assert.throws(() => remoteUrl('file:///a'));
  assert.throws(() => remoteUrl('https://user:pass@site.example/'));
  const page = installPage(
    { code: '../a.css', name: '&action=add' },
    'https://a.github.io/demo/',
  );
  const query = new URL(page, 'https://example.org').searchParams;
  assert.equal(query.get('code'), 'https://a.github.io/a.css');
  assert.deepEqual(query.getAll('action'), ['install']);
});

test('下載更新保留名稱、設定和來源，未變動時略過，拒絕錯誤回應', async () => {
  const source = {
    code: 'https://example.org/test.css',
    md5Url: 'https://example.org/md5',
  };
  const first = await download(source, async url =>
    url === source.code ? 'body{color:red}' : 'one',
  );
  const old = {
    ...first!,
    id: 4,
    name: '原名',
    enabled: false,
    autoUpdate: true,
  };
  old.advanced.saved.c = 'green';
  assert.equal(await download(source, async () => 'one', old), undefined);
  const code =
    '/* ==UserStyle==\n@advanced color c "Color" red\n==/UserStyle== */body{color:/*[[c]]*/}';
  const next = await download(
    source,
    async url => (url === source.code ? code : 'two'),
    old,
  );
  assert.equal(next?.name, '原名');
  assert.equal(next?.enabled, false);
  assert.equal(next?.autoUpdate, true);
  assert.equal(next?.updateUrl, source.code);
  assert.match(next!.sections[0]!.code, /green/);
  await assert.rejects(download(source, async () => '<html>', old));
  assert.equal(old.code, 'body{color:red}');
});

test('舊樣式更新允許尾端逗號，仍保留網域與排除條件並拒絕空項目', async () => {
  const source = { code: 'https://example.org/style.css' };
  const old = {
    ...(await download(source, async () => 'body{color:red}'))!,
    id: 1,
  };
  const load = (scope: string) =>
    download(
      source,
      async () => `@-moz-document ${scope} \n{body{color:blue}}`,
      old,
    );
  const next = await load(
    'domain("a.example"),\ndomain("b.example"), exclude(".*private"),',
  );
  assert.deepEqual(next?.sections[0]?.domains, ['a.example', 'b.example']);
  assert.deepEqual(next?.sections[0]?.exclude, ['.*private']);
  for (const invalid of [
    ',',
    'domain("")',
    'domain("a.example"),,',
    'domain("a.example"), unknown("b")',
  ])
    await assert.rejects(load(invalid), /樣式範圍/);
});

test('userstyles.org 的中文選項沿用舊版鍵名與已儲存的值', async () => {
  const source = {
    code: 'https://userstyles.org/styles/1.css',
    md5Url: 'https://update.userstyles.org/1.md5',
  };
  const json = JSON.stringify({
    name: '中文',
    css: 'p { color: /*[[u_E889B2]]*/; width: /*[[u_E5AFAC]]*/ }',
    style_settings: [
      {
        install_key: '色',
        setting_type: 'color',
        label: '色',
        style_setting_options: [{ value: 'red' }],
      },
      {
        install_key: '寬',
        setting_type: 'text',
        label: '寬',
        style_setting_options: [{ value: '10px' }],
      },
    ],
  });
  const first = await download(source, async url =>
    url === source.md5Url ? 'one' : json,
  );
  assert.ok(first);
  const form = { [usoKey('色')]: 'yellow', extra: 'hidden' };
  const preview = prepareInstall(first, undefined, form);
  assert.match(
    (await parseStyleJSON(preview)).sections[0]!.code,
    /color: yellow/,
  );
  assert.equal(preview.advanced.saved.extra, undefined);
  first.advanced.saved.u_E889B2 = 'blue';
  const old = {
    ...first,
    id: 2,
    name: '自訂',
    enabled: false,
    autoUpdate: true,
  };
  const again = await parseStyleJSON(prepareInstall(preview, old, form));
  assert.equal(again.name, old.name);
  assert.equal(again.enabled, false);
  assert.equal(again.autoUpdate, true);
  assert.match(again.sections[0]!.code, /color: blue/);
  const next = await download(
    source,
    async url => (url === source.md5Url ? 'two' : json),
    { ...first, id: 2 },
  );
  assert.match(next!.sections[0]!.code, /color: blue; width: 10px/);
});
