import {
  IconFolderOpen,
  IconHelpCircle,
  IconHistory,
  IconMenu,
  IconSetting,
} from '@douyinfe/semi-icons';
import { Empty, Nav, SideSheet, Spin, Toast } from '@douyinfe/semi-ui';
import { css } from '@emotion/css';
import { useResponsive } from 'ahooks';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import browser from 'webextension-polyfill';
import { withErrorBoundary } from '@/share/components/error-boundary';
import SemiLocale, { report } from '@/share/components/semi-locale';
import { cleanup, type Draft, drafts } from '@/share/core/recovery';
import { matchImports, prepareInstall } from '@/share/core/styles';
import type { BasicStyle } from '@/share/core/types';
import {
  type InstallSource,
  request,
  type Snapshot,
  t,
} from '@/share/pages/api';
import Recovery from './recovery';
import AdvancedSheet from './sections/advanced';
import Backup from './sections/backup';
import InstallSheet from './sections/install';
import OptionsSection from './sections/options';
import Styles from './sections/styles';

const Editor = lazy(() => import('./editor'));

const sheetClass = css`
  .semi-sidesheet-inner {
    width: 100vw;
    max-width: 800px;
  }
`;

function Manage({ data, dark }: { data: Snapshot; dark: boolean }) {
  const [search, setSearch] = useState(() => location.search);
  const params = new URLSearchParams(search);
  const action = params.get('action');
  const editing = action === 'edit' || action === 'add' || action === 'draft';
  const showAdvanced = action === 'advanced';
  const draftKey = params.get('key');
  const from = Number(params.get('from'));
  const source: InstallSource = {
    code: params.get('code') ?? '',
    name: params.get('name') ?? '',
    url: params.get('url') || undefined,
    md5Url: params.get('md5Url') || undefined,
  };
  const [page, setPage] = useState('styles');
  const [navCollapse, setNavCollapse] = useState(false);
  const responsive = useResponsive();
  const [activeStyleIds] = useState(() => data.styles.map(style => style.id));
  const [installOpen, setInstallOpen] = useState(action === 'install');
  const [draftWork, setDraftWork] = useState<Draft | null>();
  const [step, setStep] = useState<'download' | 'confirm'>(
    action === 'install' ? 'download' : 'confirm',
  );
  const [batch, setBatch] = useState<BasicStyle[]>([]);
  const [website, setWebsite] = useState<{ id?: number }>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);

  function go(
    next: Record<string, string> | null,
    mode: 'push' | 'replace' = 'push',
  ) {
    const query = next ? `?${new URLSearchParams(next).toString()}` : '';
    history[mode === 'push' ? 'pushState' : 'replaceState'](
      null,
      '',
      `options.html${query}`,
    );
    setSearch(query);
  }

  useEffect(() => {
    function sync() {
      setSearch(location.search);
      setInstallOpen(
        new URLSearchParams(location.search).get('action') === 'install',
      );
    }
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    if (!responsive.lg) setNavCollapse(true);
  }, [responsive.lg]);

  useEffect(() => {
    void cleanup(activeStyleIds).catch(report);
  }, [activeStyleIds]);

  useEffect(() => {
    if (action !== 'draft') return;
    void drafts()
      .then(items =>
        setDraftWork(items.find(item => item.key === draftKey) ?? null),
      )
      .catch(reason => {
        report(reason);
        setDraftWork(null);
      });
  }, [action, draftKey]);

  const chooseFile = () => input.current?.click();
  const existing = website
    ? [data.styles.find(s => s.id === website.id)]
    : matchImports(batch, data.styles);
  const editStyle =
    action === 'edit'
      ? data.styles.find(s => s.id === Number(params.get('id')))
      : undefined;

  function navigate(next: string) {
    if (next === 'help')
      return void browser.tabs.create({
        url: 'https://github.com/FirefoxBar/xStyle/wiki',
      });
    if (editing) closeSheet();
    setPage(next);
    main.current?.scrollTo(0, 0);
  }

  function closeSheet() {
    go(null, 'replace');
    setDraftWork(undefined);
  }

  function resetInstall() {
    setBatch([]);
    setWebsite(undefined);
    setStep('download');
    setBusy(false);
  }

  function closeInstall() {
    resetInstall();
    setInstallOpen(false);
    if (action === 'install') go(null, 'replace');
  }

  function closeAdvanced() {
    if (action === 'advanced') go(null, 'replace');
  }

  async function preview(files?: File[]) {
    setBusy(true);
    try {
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
        setWebsite(undefined);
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
      setStep('confirm');
      setInstallOpen(true);
    } catch (reason) {
      report(reason);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      if (website) {
        await request({ action: 'save', id: website.id, style: batch[0]! });
        if (from)
          void browser.tabs
            .sendMessage(from, 'installed', { frameId: 0 })
            .catch(() => {});
      } else {
        const ids = await request({ action: 'import', styles: batch });
        if (
          ids.length === 1 &&
          Object.keys(batch[0]?.advanced.item ?? {}).length > 0
        ) {
          Toast.success(t('saveComplete'));
          closeInstall();
          setPage('styles');
          go({ action: 'advanced', id: String(ids[0]) });
          return;
        }
      }
      Toast.success(t('saveComplete'));
      closeInstall();
    } catch (reason) {
      report(reason);
    } finally {
      setBusy(false);
    }
  }

  const sheetFallback = (
    <SideSheet
      placement="right"
      visible
      onCancel={closeSheet}
      title={action === 'add' ? t('addStyleTitle') : t('editStyleHeading')}
      width="100vw"
      keepDOM={false}
      className={sheetClass}
    >
      <div className="loading-screen">
        <Spin size="large" />
      </div>
    </SideSheet>
  );

  function renderEditor() {
    if (!editing) return null;
    if (action === 'draft') {
      if (draftWork === undefined) return sheetFallback;
      if (!draftWork)
        return (
          <SideSheet
            placement="right"
            visible
            onCancel={closeSheet}
            title={t('editStyleHeading')}
            width="100vw"
            keepDOM={false}
            className={sheetClass}
          >
            <Empty description={t('noData')} />
          </SideSheet>
        );
      return (
        <Suspense fallback={sheetFallback}>
          <Editor
            work={draftWork}
            style={data.styles.find(s => s.id === draftWork.id)}
            settings={data.settings}
            dark={dark}
            domain=""
            onClose={closeSheet}
          />
        </Suspense>
      );
    }
    if (action === 'edit' && !editStyle) {
      return (
        <SideSheet
          placement="right"
          visible
          onCancel={closeSheet}
          title={t('editStyleHeading')}
          width="100vw"
          keepDOM={false}
          className={sheetClass}
        >
          <Empty description={t('noData')} />
        </SideSheet>
      );
    }
    return (
      <Suspense fallback={sheetFallback}>
        <Editor
          style={editStyle}
          settings={data.settings}
          dark={dark}
          domain={params.get('domain') || ''}
          onClose={closeSheet}
        />
      </Suspense>
    );
  }

  return (
    <div className="page">
      <Nav
        className="navbar semi-always-dark"
        selectedKeys={[editing ? 'styles' : page]}
        isCollapsed={navCollapse}
        onCollapseChange={setNavCollapse}
        footer={{ collapseButton: true }}
        header={{
          logo: <img src="/images/128.png" width="36" alt="" />,
          text: 'xStyle',
        }}
        items={[
          { itemKey: 'styles', text: t('styles'), icon: <IconMenu /> },
          { itemKey: 'recovery', text: t('autoBackup'), icon: <IconHistory /> },
          {
            itemKey: 'options',
            text: t('optionsHeading'),
            icon: <IconSetting />,
          },
          {
            itemKey: 'backup',
            text: t('exportAndImport'),
            icon: <IconFolderOpen />,
          },
          { itemKey: 'help', text: t('helpAlt'), icon: <IconHelpCircle /> },
        ]}
        onSelect={({ itemKey }) => navigate(String(itemKey))}
      />
      <main className="main-content" ref={main}>
        <Styles
          {...data}
          chooseFile={chooseFile}
          visible={page === 'styles'}
          onAdd={() => go({ action: 'add' })}
          onEdit={id => go({ action: 'edit', id: String(id) })}
          onAdvanced={id => go({ action: 'advanced', id: String(id) })}
        />
        <Recovery
          styles={data.styles}
          visible={page === 'recovery'}
          onOpenDraft={key => go({ action: 'draft', key })}
        />
        <OptionsSection settings={data.settings} visible={page === 'options'} />
        <Backup
          styles={data.styles}
          chooseFile={chooseFile}
          visible={page === 'backup'}
        />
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
            if (files.length) void preview(files);
          }}
        />
        {renderEditor()}
        {showAdvanced && (
          <AdvancedSheet
            key={params.get('id') ?? ''}
            style={data.styles.find(s => s.id === Number(params.get('id')))}
            onClose={closeAdvanced}
          />
        )}
        <InstallSheet
          visible={installOpen}
          step={step}
          source={source}
          batch={batch}
          website={website}
          existing={existing}
          busy={busy}
          onCancel={closeInstall}
          onDownload={() => void preview()}
          onSave={() => void save()}
          onBatchChange={setBatch}
        />
      </main>
    </div>
  );
}

const SafeManage = withErrorBoundary(Manage);

export default function Options() {
  return (
    <SemiLocale>
      {(data, dark) => <SafeManage data={data} dark={dark} />}
    </SemiLocale>
  );
}
