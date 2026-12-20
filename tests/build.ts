import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { IDBFactory } from 'fake-indexeddb';
import type { BasicStyle } from '../src/share/core/types';
import type {
  Applied,
  FrameRequest,
  InstallRequest,
  Management,
  Snapshot,
} from '../src/share/pages/api';
import { translate } from './i18n';

for (const platform of ['chrome_v3', 'firefox_v3']) {
  const browser = platform.startsWith('chrome') ? 'chrome' : 'firefox';
  test(`${platform}：MV3 清单、后台冷启动、编译、导入与页面框架应用`, async () => {
    const dir = `dist_${platform}`;
    const read = (path: string) => readFileSync(`${dir}/${path}`, 'utf8');
    const manifest = JSON.parse(read('manifest.json'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.key, undefined);
    assert.equal(
      browser === 'chrome'
        ? manifest.background.service_worker
        : manifest.background.scripts[0],
      'scripts/background.js',
    );
    for (const file of [
      manifest.options_ui.page,
      manifest.action.default_popup,
      manifest.icons[128],
    ])
      assert.ok(read(file));
    assert.equal(manifest.content_scripts.length, 2);
    for (const script of manifest.content_scripts)
      for (const file of script.js) assert.ok(read(file));
    const locales = readdirSync(`${dir}/_locales`);
    assert.equal(locales.length, 9);
    for (const locale of locales)
      JSON.parse(read(`_locales/${locale}/messages.json`));
    const code = read('scripts/background.js');
    for (const file of readdirSync(dir, {
      recursive: true,
      encoding: 'utf8',
    }).filter(file => file.endsWith('.js'))) {
      assert.equal(
        /\bFunction\s*\(/.test(read(file)),
        false,
        `${file} 仍含动态函数构造器`,
      );
    }

    const root =
      browser === 'chrome' ? 'chrome-extension://test' : 'moz-extension://test';
    const event = { addListener() {} };
    const events = new Proxy({}, { get: () => event });
    const page = { id: 'test', url: `${root}/options.html` };
    const frame = {
      id: 'test',
      url: 'https://a.example/',
      tab: { id: 3 },
      frameId: 1,
    };
    let handle!: (
      request: Management | FrameRequest | InstallRequest,
      sender: typeof page,
    ) => Promise<{ ok: boolean; value: unknown; error?: string }>;
    const runtime = {
      id: page.id,
      getURL: (path: string) => root + path,
      sendMessage: async () => {},
      onMessage: {
        addListener: (listener: typeof handle) => (handle = listener),
      },
      onStartup: event,
      onInstalled: event,
    };
    let pending: number[] | undefined = [];
    let alarm!: (value: { name: string }) => Promise<void>;
    let cleared = '';
    const alarms = {
      onAlarm: { addListener: (listener: typeof alarm) => (alarm = listener) },
      clear: (name: string) => (cleared = name),
    };
    let stored = { settings: { 'auto-update': true } };
    const storage = {
      sync: {
        get: async () => stored,
        set: async (value: typeof stored) => {
          stored = value;
        },
      },
      local: {
        get: async () => ({ pendingUpdates: pending }),
        remove: async (key: string) => {
          assert.equal(key, 'pendingUpdates');
          pending = undefined;
        },
      },
      onChanged: event,
    };
    let opened = '';
    const tabs = {
      query: async () => [],
      create: ({ url }: { url: string }) => (opened = url),
    };
    const injected: string[] = [];
    const scripting = {
      executeScript: ({
        world,
        target,
      }: {
        world: string;
        target: { tabId: number };
      }) => {
        assert.equal(world, 'MAIN');
        assert.equal(target.tabId, 3);
        return [{ result: { color: 'red' } }];
      },
      insertCSS: ({ css }: Applied) => injected.push(css),
      removeCSS: ({ css }: Applied) => assert.equal(injected.pop(), css),
    };
    const api = new Proxy(
      {
        runtime,
        storage,
        tabs,
        scripting,
        alarms,
        i18n: { getMessage: translate },
      },
      {
        get: (obj, key) =>
          key === '__esModule' ? undefined : (Reflect.get(obj, key) ?? events),
      },
    );
    const scope = {
      chrome: api,
      browser: api,
      console,
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
      setTimeout,
      clearTimeout,
      queueMicrotask,
      performance,
      crypto,
      AbortController,
      AbortSignal,
      indexedDB: new IDBFactory(),
    };
    Object.assign(scope, { self: scope });
    runInNewContext(code, scope, {
      filename: 'background.js',
      contextCodeGeneration: { strings: false, wasm: false },
    });
    async function send(request: Management | FrameRequest) {
      const result = await handle(
        request,
        request.action === 'apply' ? frame : page,
      );
      assert.ok(result.ok, result.error);
      return result.value;
    }
    const denied = await handle({ action: 'list' }, frame);
    assert.equal(denied.ok, false);
    assert.equal(denied.error, '仅限扩展页面');
    const profile = { 'Ctrl:default': { styleBeautify: 'F6' } };
    await send({ action: 'settings', patch: { 'editor.shortcuts': profile } });
    const { settings } = (await send({ action: 'list' })) as Snapshot;
    assert.deepEqual(settings['editor.shortcuts'], profile);
    assert.equal(settings['auto-update'], true);
    await alarm({ name: 'resumeUpdates' });
    assert.equal(pending, undefined);
    assert.equal(cleared, 'resumeUpdates');
    const top = { ...frame, frameId: 0 };
    const direct = { ...top, url: 'https://a.example/demo.user.css?v=1' };
    assert.equal(
      (
        await handle(
          { action: 'install', source: { code: 'https://b.example/' } },
          direct,
        )
      ).ok,
      false,
    );
    assert.equal(
      (
        await handle(
          { action: 'install', source: { code: direct.url } },
          direct,
        )
      ).ok,
      true,
    );
    assert.equal(new URL(opened).searchParams.get('code'), direct.url);
    opened = '';
    const stylus = (await send({
      action: 'parse',
      filename: 'stylus.json',
      text: JSON.stringify([
        { settings: {} },
        {
          name: 'Style',
          sourceCode:
            '/* ==UserStyle==\n@var color accent "Accent" red\n==/UserStyle== */\na{color:var(--accent)}',
        },
      ]),
    })) as BasicStyle[];
    assert.equal(stylus.length, 1);
    assert.match(stylus[0]!.sections[0]!.code, /--accent: red/);
    assert.equal((await handle({ action: 'freestyler' }, top)).ok, false);
    assert.equal(opened, '');
    const fs = await handle(
      { action: 'freestyler' },
      { ...top, url: 'https://freestyler.ws/style/42/test' },
    );
    assert.ok(fs.ok, fs.error);
    const download = new URL(new URL(opened).searchParams.get('code')!);
    assert.equal(
      download.origin + download.pathname,
      'https://freestyler.ws/api/v2/get_css.php',
    );
    assert.deepEqual(JSON.parse(download.searchParams.get('json')!), [
      { id: '42', params: { color: 'red' } },
    ]);
    for (const [ext, text] of [
      ['css', 'body {color:red}'],
      ['less', '@c:red; body {color:@c}'],
      ['scss', '$c:red; body {color:$c}'],
    ] as const) {
      const styles = (await send({
        action: 'parse',
        filename: `test.${ext}`,
        text,
      })) as BasicStyle[];
      assert.match(styles[0]!.sections[0]!.code, /color:\s*red/);
      await send({ action: 'import', styles });
      await send({ action: 'import', styles });
    }
    const { styles } = (await send({ action: 'list' })) as Snapshot;
    assert.equal(styles.length, 3);
    const result = (await send({
      action: 'apply',
      html: true,
      applied: [],
    })) as { applied: Applied[] };
    assert.equal(injected.length, 3);
    const sections = (await send({
      action: 'preview',
      style: { ...styles[0]!, code: 'body{color:blue}' },
    })) as BasicStyle['sections'];
    await send({
      action: 'apply',
      html: true,
      applied: result.applied,
      preview: { id: styles[0]!.id, sections },
    });
    assert.equal(injected.length, 3);
    assert.match(injected[0]!, /blue/);
    await send({ action: 'apply', html: true, applied: result.applied });
    assert.match(injected[0]!, /red/);
    for (const { id } of styles) await send({ action: 'remove', id });
    await send({ action: 'apply', html: true, applied: result.applied });
    assert.equal(injected.length, 0);
    const backup = styles.slice(0, 2).map((style, i) => ({
      ...style,
      url: 'https://example.org/',
      enabled: i === 0,
    }));
    await send({ action: 'import', styles: backup });
    const first = ((await send({ action: 'list' })) as Snapshot).styles;
    assert.equal(first.length, 2);
    await send({
      action: 'import',
      styles: [{ ...backup[1]!, name: '改版' }, backup[0]!],
    });
    const restored = ((await send({ action: 'list' })) as Snapshot).styles;
    assert.equal(restored.length, 2);
    assert.equal(restored[0]!.id, first[0]!.id);
    assert.equal(restored[0]!.code, backup[0]!.code);
    assert.equal(restored[0]!.enabled, true);
    assert.equal(restored[1]!.id, first[1]!.id);
    assert.equal(restored[1]!.name, '改版');
    assert.equal(restored[1]!.enabled, false);
    const id = restored[1]!.id;
    await send({ action: 'autoUpdate', id, enabled: true });
    const toggled = ((await send({ action: 'list' })) as Snapshot).styles[1]!;
    assert.equal(toggled.autoUpdate, true);
    assert.equal(toggled.enabled, false);
    assert.equal(toggled.lastModified, restored[1]!.lastModified);
    const uso = { ...top, url: 'https://userstyles.org/styles/42/test' };
    assert.equal((await handle({ action: 'usoInstalled' }, uso)).value, false);
    const draft = { ...backup[0]!, url: uso.url };
    const savedId = (await send({ action: 'save', style: draft })) as number;
    assert.ok(Number.isInteger(savedId));
    assert.equal(
      await send({
        action: 'save',
        id: savedId,
        style: { ...draft, name: '再次保存' },
      }),
      savedId,
    );
    assert.equal(
      ((await send({ action: 'list' })) as Snapshot).styles.find(
        s => s.id === savedId,
      )?.name,
      '再次保存',
    );
    assert.equal((await handle({ action: 'usoInstalled' }, uso)).value, true);
    assert.equal((await handle({ action: 'usoInstalled' }, top)).value, false);
    const install = await handle(
      { action: 'install', source: { code: '/styles/42.css', url: uso.url } },
      uso,
    );
    assert.ok(install.ok, install.error);
    assert.equal(new URL(opened).searchParams.get('from'), '3');
    const invalid = await handle(
      {
        action: 'import',
        styles: [
          { ...backup[0]!, url: 'https://new.example/' },
          { ...backup[1]!, code: 'a{' },
        ],
      },
      page,
    );
    assert.equal(invalid.ok, false);
    assert.equal(
      ((await send({ action: 'list' })) as Snapshot).styles.length,
      3,
    );
    await send({ action: 'restore', key: 4, deleted: true });
    assert.equal(
      ((await send({ action: 'list' })) as Snapshot).styles.find(
        s => s.id === styles[0]!.id,
      )?.name,
      styles[0]!.name,
    );
    assert.equal(
      (await handle({ action: 'restore', key: 4, deleted: true }, page)).ok,
      false,
    );
    const old = restored[0]!;
    const comparison = {
      old,
      next: { ...old, code: 'b{}', lastModified: old.lastModified + 1 },
    };
    assert.equal(await send({ action: 'update', comparison }), true);
    assert.equal(
      (await handle({ action: 'update', comparison }, page)).ok,
      false,
    );
  });
}
