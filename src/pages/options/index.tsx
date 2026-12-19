import { lazy, Suspense, useRef, useState } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Nav from '@douyinfe/semi-ui/lib/es/navigation';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { IconFolderOpen, IconHelpCircle, IconMenu, IconSetting } from '@douyinfe/semi-icons';
import { css } from '@emotion/css';
import { useResponsive } from 'ahooks';
import browser from 'webextension-polyfill';
import SemiLocale, { report } from '@/share/components/semi-locale';
import { matchImports } from '@/share/core/styles';
import type { BasicStyle, Settings } from '@/share/core/types';
import { request, t, type InstallSource, type Snapshot } from '@/share/pages/api';
import Styles from './sections/styles';
import { exportFile } from './sections/styles/style-card';

const Editor = lazy(() => import('./editor'));

const params = new URLSearchParams(location.search);
const action = params.get('action');
const source: InstallSource = {
  code: params.get('code') ?? '',
  name: params.get('name') ?? '',
  url: params.get('url') || undefined,
  md5Url: params.get('md5Url') || undefined,
};
const nav = [
  { itemKey: 'styles', text: t('styles'), icon: <IconMenu /> },
  { itemKey: 'options', text: t('optionsHeading'), icon: <IconSetting /> },
  { itemKey: 'backup', text: t('exportAndImport'), icon: <IconFolderOpen /> },
  { itemKey: 'help', text: t('helpAlt'), icon: <IconHelpCircle /> },
];
function Preferences({ settings }: { settings: Settings }) {
  const update = (patch: Partial<Settings>) => request({ action: 'settings', patch }).catch(report);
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
          <Switch aria-label={t(label)} checked={settings[key]} onChange={(value) => update({ [key]: value })} />
        </div>
      ))}
      <label className="row">
        {t('cm_theme')}
        <select value={settings['dark-mode']} onChange={(e) => update({ 'dark-mode': e.target.value })}>
          <option value="auto">◐ Auto</option>
          <option value="on">☾ Dark</option>
          <option value="off">☀ Light</option>
        </select>
      </label>
      <h2>{t('editorSetting')}</h2>
      <label className="row">
        {t('cm_theme')}
        <select value={settings['editor.theme']} onChange={(e) => update({ 'editor.theme': e.target.value })}>
          <option value="default">◐ Auto</option>
          <option value="dark">☾ Dark</option>
          <option value="light">☀ Light</option>
        </select>
      </label>
      <label className="row">
        {t('cm_keyMap')}
        <select value={settings['editor.keyMap']} onChange={(e) => update({ 'editor.keyMap': e.target.value })}>
          {['default', 'vim', 'emacs', 'sublime'].map((name) => (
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
          ['editor.lintDelay', 'issues', 100, 10000],
          ['editor.gt.port', 'GT_port', 1, 65535],
        ] as const
      ).map(([key, label, min, max]) => (
        <label className="row" key={key}>
          {t(label)}
          {key === 'editor.lintDelay' ? ' (ms)' : ''}
          <input
            type="number"
            key={settings[key]}
            defaultValue={settings[key]}
            min={min}
            max={max}
            required
            onBlur={(e) => {
              if (e.target.reportValidity()) void update({ [key]: e.target.valueAsNumber });
            }}
          />
        </label>
      ))}
    </div>
  );
}

function Manage({ data }: { data: Snapshot }) {
  const [page, setPage] = useState(action === 'install' ? 'download' : 'styles');
  const [batch, setBatch] = useState<BasicStyle[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const responsive = useResponsive();
  const chooseFile = () => input.current?.click();
  const existing = matchImports(batch, data.styles);
  function navigate(next: string) {
    if (next === 'help') return void browser.tabs.create({ url: 'https://github.com/FirefoxBar/xStyle/wiki' });
    if (action === 'install') history.replaceState(null, '', 'options.html');
    setPage(next);
    setBatch([]);
  }
  async function preview(file?: File) {
    setBusy(true);
    const styles = file
      ? await request({ action: 'parse', text: await file.text(), filename: file.name })
      : [await request({ action: 'download', source })];
    if (!styles.length) throw new Error(t('fileTypeUnknown'));
    setBatch(styles);
    setPage('confirm');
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
          header={{ logo: <img src="/images/128.png" width="32" alt="" />, text: 'xStyle' }}
          onSelect={({ itemKey }) => {
            if (!busy) navigate(String(itemKey));
          }}
        />
      </aside>
      <main className="stack">
        <input
          type="file"
          hidden
          ref={input}
          accept=".css,.less,.scss,.json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) run(preview(file));
          }}
        />
        {busy && <progress />}
        {page === 'styles' && <Styles {...data} chooseFile={chooseFile} />}
        {page === 'options' && <Preferences settings={data.settings} />}
        {page === 'backup' && (
          <>
            <h1>{t('exportAndImport')}</h1>
            <div className="tools">
              <Button onClick={() => exportFile(data.styles)}>{t('bckpInstStyles')}</Button>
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
              <Button loading={busy} theme="solid" onClick={() => run(preview())}>
                {t('confirmYes')}
              </Button>
            </div>
          </>
        )}
        {page === 'confirm' && (
          <>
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
                <details>
                  <summary>{t('sectionCode')}</summary>
                  <pre style={{ whiteSpace: 'pre-wrap' }}>{s.code}</pre>
                </details>
              </div>
            ))}
            <div className="tools">
              <Button disabled={busy} onClick={() => navigate('styles')}>
                {t('confirmNo')}
              </Button>
              <Button
                theme="solid"
                loading={busy}
                onClick={() => {
                  setBusy(true);
                  run(
                    request({ action: 'import', styles: batch }).then(() => {
                      Toast.success(t('saveComplete'));
                      navigate('styles');
                    }),
                  );
                }}
              >
                {t('importLabel')}
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function Options() {
  return (
    <SemiLocale>
      {(data, dark) => {
        if (action !== 'edit' && action !== 'add') return <Manage data={data} />;
        const style = action === 'edit' ? data.styles.find((s) => s.id === Number(params.get('id'))) : undefined;
        if (action === 'edit' && !style) return <a href="options.html">{t('openManage')}</a>;
        return (
          <Suspense fallback={<progress />}>
            <Editor style={style} settings={data.settings} dark={dark} domain={params.get('domain') || ''} />
          </Suspense>
        );
      }}
    </SemiLocale>
  );
}
