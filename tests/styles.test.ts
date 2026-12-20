import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  replaceStyles,
  stylesTransaction,
} from '../src/pages/background/core/db';
import { domainChoices } from '../src/pages/popup/domains';
import {
  archive,
  cleanup,
  deleteDraft,
  drafts,
  purge,
  saveDraft,
  versions,
} from '../src/share/core/recovery';
import {
  sectionAppliesToUrl,
  sectionWithDefaults,
} from '../src/share/core/styles';
import type { BasicStyle, SavedStyle } from '../src/share/core/types';

test('以既有数据库格式读取，保留 ID、偏好及排除条件；事务失败不覆盖', async () => {
  const original = {
    id: 19,
    name: '旧样式',
    enabled: 0,
    custom: true,
    sections: [
      { code: 'body{}', domains: ['a.example'], exclude: ['.*private'] },
    ],
  };
  await stylesTransaction(store => store.add(original));
  const [style] = await stylesTransaction();
  assert.ok(style);
  assert.equal(style.id, 19);
  assert.equal(style.enabled, false);
  assert.equal(Reflect.get(style, 'custom'), true);
  assert.match(style.code, /domain\("a.example"\), exclude\("\.\*private"\)/);
  await assert.rejects(
    stylesTransaction(store => {
      store.delete(19);
      throw new Error('取消');
    }),
    /取消/,
  );
  assert.deepEqual(await stylesTransaction(), [style]);
});

test('草稿可保留未完成的内容，覆盖与删除前保存版本，清空时不影响其他样式', async () => {
  await stylesTransaction(store =>
    store.put({ id: 64, name: '版本', sections: [{ code: 'body{}' }] }),
  );
  const old = (await stylesTransaction()).find(s => s.id === 64);
  assert.ok(old);
  const draft = { key: 'a', time: 1, style: { ...old, code: 'a{' } };
  await saveDraft(draft);
  assert.deepEqual(await drafts(), [draft]);
  await deleteDraft('a');
  assert.deepEqual(await drafts(), []);
  for (let i = 0; i < 21; i++) await archive([{ ...old, code: String(i) }]);
  await replaceStyles(
    styles => styles.filter(s => s.id === 64),
    store => store.delete(old.id),
  );
  const records = await versions();
  assert.equal(records.length, 20);
  assert.equal(records[0]?.style.code, '2');
  assert.deepEqual(records.at(-1)?.style, old);
  assert.equal(
    (await stylesTransaction()).some(s => s.id === 64),
    false,
  );
  await archive([{ ...old, id: 42 }]);
  await purge(old.id);
  assert.deepEqual(
    (await versions()).map(r => r.style.id),
    [42],
  );
});

test('每个样式最多保留 20 条草稿，其他样式不受影响', async () => {
  const style = {} as BasicStyle;
  for (let index = 0; index < 21; index++)
    await saveDraft({
      key: `limit-${index}`,
      id: 880,
      time: index + 1,
      style,
    });
  await saveDraft({ key: 'other-style', id: 881, time: 1, style });
  const list = await drafts();
  const limited = list.filter(draft => draft.id === 880);
  assert.equal(limited.length, 20);
  assert.equal(
    limited.some(draft => draft.key === 'limit-0'),
    false,
  );
  assert.equal(
    limited.some(draft => draft.key === 'limit-1'),
    true,
  );
  assert.equal(
    list.some(draft => draft.key === 'other-style'),
    true,
  );
});

test('打开选项页时清理过期草稿与回收站，保留进行中的版本历史', async () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const saved = (id: number, code: string) =>
    ({
      id,
      name: `style-${id}`,
      type: 'css',
      enabled: true,
      sections: [],
      advanced: { item: {}, saved: {} },
      code,
      lastModified: 0,
    }) as SavedStyle;
  const originalNow = Date.now;
  try {
    Date.now = () => now - 10 * day;
    await archive([saved(9901, 'active-old')]);
    await archive([saved(9902, 'trash-a')]);
    Date.now = () => now - 8 * day;
    await archive([saved(9902, 'trash-b')]);
    Date.now = () => now - 2 * day;
    await archive([saved(9903, 'trash-recent')]);
  } finally {
    Date.now = originalNow;
  }
  const style = {} as BasicStyle;
  await saveDraft({ key: 'ttl-old', id: 9904, time: now - 4 * day, style });
  await saveDraft({ key: 'ttl-new', id: 9905, time: now - 2 * day, style });

  await cleanup([9901], now);

  const remainingDrafts = await drafts();
  assert.equal(
    remainingDrafts.some(draft => draft.key === 'ttl-old'),
    false,
  );
  assert.equal(
    remainingDrafts.some(draft => draft.key === 'ttl-new'),
    true,
  );
  const records = await versions();
  assert.equal(records.filter(record => record.style.id === 9901).length, 1);
  assert.equal(
    records.some(record => record.style.id === 9902),
    false,
  );
  assert.equal(records.filter(record => record.style.id === 9903).length, 1);
});

test('网址、前缀、域名及正则表达式取并集，排除条件优先', () => {
  const section = sectionWithDefaults({
    urls: ['https://a.example/'],
    domains: ['b.example'],
    urlPrefixes: ['https://c.example/path'],
    regexps: ['https://d[.]example/[0-9]+'],
    exclude: ['.*private'],
  });
  for (const page of [
    'a.example/',
    'b.example/',
    'sub.b.example/',
    'c.example/path/1',
    'd.example/2',
  ]) {
    assert.equal(sectionAppliesToUrl(section, `https://${page}`), true, page);
  }
  for (const page of [
    'a.example/other',
    'ab.example/',
    'b.example/private',
    'c.example/',
    'd.example/2x',
  ]) {
    assert.equal(sectionAppliesToUrl(section, `https://${page}`), false, page);
  }
  assert.equal(
    sectionAppliesToUrl(
      sectionWithDefaults({ exclude: ['('] }),
      'https://a.example/',
    ),
    false,
  );
});

test('新增范围不跨越共用后缀，也不拆分 IP 地址', () => {
  assert.deepEqual(domainChoices('a.b.example.com.tw'), [
    'a.b.example.com.tw',
    'b.example.com.tw',
    'example.com.tw',
  ]);
  assert.deepEqual(domainChoices('demo.github.io'), ['demo.github.io']);
  assert.deepEqual(domainChoices('127.0.0.1'), ['127.0.0.1']);
  assert.deepEqual(domainChoices(''), []);
});
