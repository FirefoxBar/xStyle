import {
  IconFolderOpen,
  IconHelpCircle,
  IconMenu,
  IconSetting,
} from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Nav from '@douyinfe/semi-ui/lib/es/navigation';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { css } from '@emotion/css';
import { useResponsive } from 'ahooks';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import browser from 'webextension-polyfill';
import SemiLocale, { report } from '@/share/components/semi-locale';
import { type Draft, drafts } from '@/share/core/recovery';
import { matchImports, prepareInstall } from '@/share/core/styles';
import type { BasicStyle, Settings } from '@/share/core/types';
import {
  type InstallSource,
  request,
  type Snapshot,
  t,
} from '@/share/pages/api';
import { palettes } from './editor/palettes';
import ShortcutTable from './editor/shortcut-table';
import { shortcuts } from './editor/shortcuts';
import Recovery from './recovery';
import Styles from './sections/styles';
import { exportFile } from './sections/styles/style-card';

const Editor = lazy(() => import('./editor'));
const AdvancedValues = lazy(() =>
  import('./editor/advanced').then(({ AdvancedValues }) => ({
    default: AdvancedValues,
  })),
);

const params = new URLSearchParams(location.search);
const action = params.get('action');
const from = Number(params.get('from'));
const source: InstallSource = {
  code: params.get('code') ?? '',
  name: params.get('name') ?? '',
  url: params.get('url') || undefined,
  md5Url: params.get('md5Url') || undefined,
};
const nav = [
  { itemKey: 'styles', text: t('styles'), icon: <IconMenu /> },
  { itemKey: 'recovery', text: t('undo'), icon: <IconFolderOpen /> },
  { itemKey: 'options', text: t('optionsHeading'), icon: <IconSetting /> },
  { itemKey: 'backup', text: t('exportAndImport'), icon: <IconFolderOpen /> },
  { itemKey: 'help', text: t('helpAlt'), icon: <IconHelpCircle /> },
];
function Preferences({ settings }: { settings: Settings }) {
  const update = (patch: Partial<Settings>) =>
    request({ action: 'settings', patch }).catch(report);
  const bindings = shortcuts(settings);
  return (
    <div className="stack" style={{ maxWidth: 580 }}>
      <h1>{t('optionsHeading')}</h1>
      {(
        [
          ['disableAll', 'disableAllStyles'],
          ['show-badge', 'menuShowBadge'],
          ['auto-update', 'autoUpdateStyles'],
          ['only-applies-html', 'onlyAppliesToHTML'],
          ['compact-popup', 'displayCompactPopup'],
          ['editor.lineWrapping', 'cm_lineWrapping'],
          ['editor.indentWithTabs', 'cm_indentWithTabs'],
          ['editor.smartIndent', 'cm_smartIndent'],
        ] as const
      ).map(([key, label]) => (
        <div className="row" key={key}>
          {t(label)}
          <Switch
            aria-label={t(label)}
            checked={settings[key]}
            onChange={value => update({ [key]: value })}
          />
        </div>
      ))}
      <label className="row">
        {t('interfaceTheme')}
        <select
          value={settings['dark-mode']}
          onChange={e => update({ 'dark-mode': e.target.value })}
        >
          <option value="auto">{t('followSystem')}</option>
          <option value="off">{t('themeLight')}</option>
          <option value="on">{t('themeDark')}</option>
        </select>
      </label>
      <h2>{t('editorSetting')}</h2>
      <label className="row">
        {t('cm_theme')}
        <select
          value={settings['editor.theme']}
          onChange={e => update({ 'editor.theme': e.target.value })}
        >
          <option value="default">{t('followInterface')}</option>
          <option value="light">{t('themeLight')}</option>
          <option value="dark">{t('themeDark')}</option>
          {(['light', 'dark'] as const).map(scheme => (
            <optgroup
              key={scheme}
              label={t(scheme === 'light' ? 'themeLight' : 'themeDark')}
            >
              {palettes[scheme].map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="row">
        {t('cm_keyMap')}
        <select
          value={settings['editor.keyMap']}
          onChange={e => update({ 'editor.keyMap': e.target.value })}
        >
          {['default', 'vim', 'emacs', 'sublime'].map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['editor.tabSize', 'cm_tabSize', 1, 16],
          ['editor.fontSize', 'fontSize', 8, 64],
          ['editor.initAdvanced', 'advancedInitMax', 0, 100],
          ['editor.lintDelay', 'cm_lintDelay', 100, 10000],
          ['editor.gt.port', 'GT_port', 1, 65535],
        ] as const
      ).map(([key, label, min, max]) => (
        <label className="row" key={key}>
          {t(label)}
          <input
            type="number"
            key={settings[key]}
            defaultValue={settings[key]}
            min={min}
            max={max}
            required
            onBlur={e => {
              if (e.target.reportValidity())
                void update({ [key]: e.target.valueAsNumber });
            }}
          />
        </label>
      ))}
      <ShortcutTable
        key={bindings.profile}
        bindings={bindings}
        update={custom =>
          update({
            'editor.shortcuts': {
              ...settings['editor.shortcuts'],
              [bindings.profile]: custom,
            },
          })
        }
      />
    </div>
  );
}

function Manage({ data }: { data: Snapshot }) {
  const [page, setPage] = useState(
    action === 'install' ? 'download' : 'styles',
  );
  const [batch, setBatch] = useState<BasicStyle[]>([]);
  const [website, setWebsite] = useState<{ id?: number }>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const responsive = useResponsive();
  const chooseFile = () => input.current?.click();
  const existing = website
    ? [data.styles.find(s => s.id === website.id)]
    : matchImports(batch, data.styles);
  function navigate(next: string) {
    if (next === 'help')
      return void browser.tabs.create({
        url: 'https://github.com/FirefoxBar/xStyle/wiki',
      });
    if (action === 'install') history.replaceState(null, '', 'options.html');
    setPage(next);
    setBatch([]);
    setWebsite(undefined);
  }
  async function preview(files?: File[]) {
    setBusy(true);
    if (files) {
      const styles: BasicStyle[] = [];
      for (const file of files) {
        const parsed = await request({
          action: 'parse',
          text: await file.text(),
          filename: file.name,
        }).catch(error => {
          throw new Error(`${file.name}：${error}`);
        });
        if (!parsed.length)
          throw new Error(`${file.name}：${t('fileTypeUnknown')}`);
        styles.push(...parsed);
      }
      setBatch(styles);
    } else {
      const style = await request({ action: 'download', source });
      const [old] = matchImports([style], data.styles);
      const form =
        from && new URL(source.code).hostname === 'userstyles.org'
          ? ((await browser.tabs
              .sendMessage(from, 'usoSelections', { frameId: 0 })
              .catch(() => undefined)) as Record<string, string> | undefined)
          : undefined;
      setWebsite({ id: old?.id });
      setBatch([prepareInstall(style, old, form)]);
    }
    setPage('confirm');
  }
  async function save() {
    setBusy(true);
    if (website) {
      await request({ action: 'save', id: website.id, style: batch[0]! });
      if (from)
        void browser.tabs
          .sendMessage(from, 'installed', { frameId: 0 })
          .catch(() => {});
    } else await request({ action: 'import', styles: batch });
    Toast.success(t('saveComplete'));
    navigate('styles');
  }
  function run(task: Promise<void>) {
    void task.catch(report).finally(() => setBusy(false));
  }
  return (
    <div
      className={css`
        display: flex;
        min-height: 100vh;
        > aside {
          height: 100vh;
          position: sticky;
          top: 0;
          background: var(--semi-color-bg-0);
        }
        > main {
          flex: 1;
          min-width: 0;
          padding: clamp(12px, 3vw, 36px);
          background: var(--semi-color-fill-0);
        }
      `}
    >
      <aside theme-mode="dark">
        <Nav
          style={{ height: '100%' }}
          isCollapsed={!responsive.lg}
          selectedKeys={[page]}
          items={nav}
          header={{
            logo: <img src="/images/128.png" width="32" alt="" />,
            text: 'xStyle',
          }}
          onSelect={({ itemKey }) => {
            if (!busy) navigate(String(itemKey));
          }}
        />
      </aside>
      <main className="stack">
        <input
          type="file"
          multiple
          disabled={busy}
          hidden
          ref={input}
          accept=".css,.less,.scss,.json"
          onChange={e => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length) run(preview(files));
          }}
        />
        {busy && <progress />}
        {page === 'styles' && <Styles {...data} chooseFile={chooseFile} />}
        {page === 'recovery' && <Recovery styles={data.styles} />}
        {page === 'options' && <Preferences settings={data.settings} />}
        {page === 'backup' && (
          <>
            <h1>{t('exportAndImport')}</h1>
            <div className="tools">
              <Button onClick={() => exportFile('xStyle.json', data.styles)}>
                {t('bckpInstStyles')}
              </Button>
              <Button onClick={chooseFile}>{t('retrieveBckp')}</Button>
            </div>
          </>
        )}
        {page === 'download' && (
          <>
            <h1>{t('styleInstall', [source.name || source.code])}</h1>
            <bdi>{source.code}</bdi>
            <bdi>{source.md5Url}</bdi>
            <div className="tools">
              <Button disabled={busy} onClick={() => navigate('styles')}>
                {t('confirmNo')}
              </Button>
              <Button
                loading={busy}
                theme="solid"
                onClick={() => run(preview())}
              >
                {t('confirmYes')}
              </Button>
            </div>
          </>
        )}
        {page === 'confirm' && (
          <form
            className="stack"
            onSubmit={e => {
              e.preventDefault();
              run(save());
            }}
          >
            <h1>
              {t('importLabel')} · {batch.length}
            </h1>
            {batch.map((s, i) => (
              <div key={i}>
                <strong>{s.name}</strong>{' '}
                {existing[i] && (
                  <mark>
                    {t('replace')}：{existing[i].name}
                  </mark>
                )}
                <div>{s.url}</div>
                <div>{s.updateUrl}</div>
                <div>{s.md5Url}</div>
                {website && (
                  <fieldset disabled={busy} className="stack">
                    <label>
                      {t('styleName')}{' '}
                      <input
                        required
                        value={s.name}
                        onChange={e =>
                          setBatch([{ ...s, name: e.target.value }])
                        }
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={e =>
                          setBatch([{ ...s, enabled: e.target.checked }])
                        }
                      />
                      {t('styleEnabledLabel')}
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!s.autoUpdate}
                        onChange={e =>
                          setBatch([{ ...s, autoUpdate: e.target.checked }])
                        }
                      />
                      {t('autoUpdateLabel')}
                    </label>
                    {Object.keys(s.advanced.item).length > 0 && (
                      <Suspense fallback={<progress />}>
                        <AdvancedValues
                          advanced={s.advanced}
                          change={advanced => setBatch([{ ...s, advanced }])}
                        />
                      </Suspense>
                    )}
                  </fieldset>
                )}
                <details>
                  <summary>{t('sectionCode')}</summary>
                  <pre style={{ whiteSpace: 'pre-wrap' }}>{s.code}</pre>
                </details>
              </div>
            ))}
            <div className="tools">
              <Button
                htmlType="button"
                disabled={busy}
                onClick={() => navigate('styles')}
              >
                {t('confirmNo')}
              </Button>
              <Button theme="solid" loading={busy} htmlType="submit">
                {t('importLabel')}
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function Options() {
  const [work, setWork] = useState<Draft | null>();
  useEffect(() => {
    if (action === 'draft')
      void drafts()
        .then(items =>
          setWork(items.find(item => item.key === params.get('key')) ?? null),
        )
        .catch(reason => {
          report(reason);
          setWork(null);
        });
  }, []);
  return (
    <SemiLocale>
      {(data, dark) => {
        if (action === 'draft') {
          if (work === undefined) return <progress />;
          if (!work) return <a href="options.html">{t('openManage')}</a>;
          return (
            <Suspense fallback={<progress />}>
              <Editor
                work={work}
                style={data.styles.find(s => s.id === work.id)}
                settings={data.settings}
                dark={dark}
                domain=""
              />
            </Suspense>
          );
        }
        if (action !== 'edit' && action !== 'add')
          return <Manage data={data} />;
        const style =
          action === 'edit'
            ? data.styles.find(s => s.id === Number(params.get('id')))
            : undefined;
        if (action === 'edit' && !style)
          return <a href="options.html">{t('openManage')}</a>;
        return (
          <Suspense fallback={<progress />}>
            <Editor
              style={style}
              settings={data.settings}
              dark={dark}
              domain={params.get('domain') || ''}
            />
          </Suspense>
        );
      }}
    </SemiLocale>
  );
}
