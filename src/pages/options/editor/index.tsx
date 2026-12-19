import {
  copyLineDown,
  deleteLine,
  insertNewline,
  selectLine,
  toggleBlockComment,
  undo,
} from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { less } from '@codemirror/lang-less';
import { sass } from '@codemirror/lang-sass';
import { foldAll, indentUnit, unfoldAll } from '@codemirror/language';
import { diagnosticCount, linter, openLintPanel } from '@codemirror/lint';
import {
  gotoLine,
  openSearchPanel,
  selectNextOccurrence,
} from '@codemirror/search';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import {
  IconAlertCircle,
  IconHelpCircle,
  IconPlus,
  IconSave,
  IconSearch,
} from '@douyinfe/semi-icons';
import {
  Banner,
  Button,
  Card,
  Checkbox,
  Collapse,
  Input,
  Modal,
  Popconfirm,
  Select,
  SideSheet,
  Space,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import { css as emotionCss } from '@emotion/css';
import { emacs } from '@replit/codemirror-emacs';
import { showMinimap } from '@replit/codemirror-minimap';
import { vim } from '@replit/codemirror-vim';
import CodeMirror, {
  EditorState,
  EditorView,
  type ReactCodeMirrorRef,
  Transaction,
} from '@uiw/react-codemirror';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Draft, deleteDraft, saveDraft } from '@/share/core/recovery';
import {
  type BasicStyle,
  properties,
  type SavedStyle,
  type Settings,
} from '@/share/core/types';
import { headerPattern, isUserCss, userStyle } from '@/share/core/userstyle';
import { request, t } from '@/share/pages/api';
import AdvancedOptions, { AdvancedValues } from './advanced';
import { colors } from './colors';
import { discover, incoming, outgoing } from './ghost';
import Preview from './preview';
import ShortcutTable from './shortcut-table';
import { shortcutKey, shortcuts } from './shortcuts';
import { editorTheme } from './theme';
import { beautify, completions, issues, ruleChange } from './tools';

const commands = {
  search: openSearchPanel,
  editGotoLine: gotoLine,
  undo,
  issues: openLintPanel,
  selectNextOccurrence,
  selectLine,
  copyLineDown,
  deleteLine,
  toggleBlockComment,
  foldAll,
  unfoldAll,
};

const sheetClass = emotionCss`
  .semi-sidesheet-inner {
    width: calc(100vw - 120px);
    max-width: none;
    .semi-collapse {
      .semi-collapse-header {
        margin-left: 0;
        margin-right: 0;
      }
      .semi-collapse-content {
        padding-left: 0;
        padding-right: 0;
      }
    }
  }
  .semi-sidesheet-body {
    padding-top: 16px;
  }
  @media screen and (max-width: 768px) {
    .semi-sidesheet-inner {
      width: 100vw;
    }
  }
`;

export default function Editor({
  work,
  style,
  settings,
  dark,
  domain,
  onClose,
}: {
  work?: Draft;
  style?: SavedStyle;
  settings: Settings;
  dark: boolean;
  domain: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<BasicStyle>(
    () =>
      work?.style ??
      (style
        ? {
            ...style,
            code: isUserCss(style.code)
              ? style.code
              : style.code.replace(headerPattern, ''),
          }
        : {
            name: domain,
            type: 'css',
            enabled: true,
            sections: [],
            lastModified: 0,
            advanced: { item: {}, saved: {} },
            code: domain
              ? `@-moz-document domain(${JSON.stringify(domain)}) {\n  \n}`
              : '',
          }),
  );
  const [busy, setBusy] = useState(false);
  const [problemCount, setProblemCount] = useState(0);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [minimap, setMinimap] = useState(false);
  const [scope, setScope] =
    useState<(typeof properties)[keyof typeof properties]>('domain');
  const [condition, setCondition] = useState(domain);
  const [scopeOpen, setScopeOpen] = useState(false);
  const bindings = useMemo(() => shortcuts(settings), [settings]);
  const themeId = settings['editor.theme'];
  const theme = useMemo(() => editorTheme(themeId, dark), [themeId, dark]);
  const [id, setId] = useState(style?.id);
  const [saved, setSaved] = useState<BasicStyle | undefined>(
    work ? undefined : draft,
  );
  const [key] = useState(() => work?.key ?? crypto.randomUUID());
  const [original] = useState(
    () => work?.original ?? headerPattern.exec(style?.code ?? '')?.[0],
  );
  const [stored, setStored] = useState<BasicStyle>();
  const dirty = draft !== saved;
  const [error, setError] = useState('');
  useEffect(() => {
    if (!dirty || busy) return;
    let written = false;
    function persist() {
      if (written) return;
      written = true;
      void saveDraft({ key, id, original, time: Date.now(), style: draft })
        .then(() => setStored(draft))
        .catch(reason => setError(String(reason)));
    }
    const timer = setTimeout(persist, 500);
    window.addEventListener('pagehide', persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
    };
  }, [dirty, draft, id, key, original, busy]);
  function change(patch: Partial<BasicStyle>) {
    setDraft(previous => ({ ...previous, ...patch }));
  }
  const editor = useRef<ReactCodeMirrorRef>(null);
  function insert(selector?: string, url?: URL) {
    const view = editor.current?.view;
    if (!view) return;
    const kind = url ? (url.hostname ? 'domain' : 'url') : scope;
    const value = url ? url.hostname || url.href : condition.trim();
    if (!selector && (kind === 'regexp' || kind === 'exclude')) {
      try {
        new RegExp(value);
      } catch {
        return Toast.error(t('styleBadRegexp'));
      }
    }
    view.dispatch(
      ruleChange(
        view.state,
        selector && !url ? undefined : { kind, value },
        selector,
      ),
    );
    view.focus();
  }
  function addScope() {
    if (!condition.trim()) return;
    insert();
    setScopeOpen(false);
  }
  const socket = useRef<WebSocket>();
  const connection = useRef<AbortController>();
  const [ghost, setGhost] = useState<'off' | 'connecting' | 'active'>('off');
  function disconnect() {
    connection.current?.abort();
    socket.current?.close();
    socket.current = undefined;
    setGhost('off');
  }
  async function connect() {
    const controller = new AbortController();
    const { signal } = controller;
    connection.current = controller;
    setGhost('connecting');
    setError('');
    function fail(reason: unknown) {
      if (signal.aborted) return;
      disconnect();
      setError(
        reason instanceof Error && reason.message === 'GT_fail_version'
          ? t(reason.message)
          : `${t('GT_fail_connect')}：${reason}`,
      );
    }
    try {
      const permission = await navigator.permissions
        ?.query({ name: 'loopback-network' as PermissionName })
        .catch(() => null);
      if (permission?.state === 'denied')
        throw new Error('請在瀏覽器設定中允許本機連線');
      const url = await discover(Number(settings['editor.gt.port']), signal);
      if (signal.aborted) return;
      const ws = new WebSocket(url);
      socket.current = ws;
      const timeout = setTimeout(() => fail('WebSocket 連線逾時'), 5000);
      signal.addEventListener('abort', () => clearTimeout(timeout), {
        once: true,
      });
      ws.onopen = () => {
        clearTimeout(timeout);
        if (signal.aborted) return;
        setGhost('active');
        ws.send(outgoing(editor.current!.view!.state, draft.name, draft.type));
      };
      ws.onmessage = event => {
        const view = editor.current?.view;
        if (!view || signal.aborted) return;
        try {
          view.dispatch(incoming(view.state, event.data));
        } catch (reason) {
          fail(reason);
        }
      };
      ws.onerror = () => fail(url);
      ws.onclose = () => {
        if (!signal.aborted) disconnect();
      };
    } catch (reason) {
      fail(reason);
    }
  }
  useEffect(() => {
    if (location.hash === '#advanced')
      document.getElementById('advanced')?.scrollIntoView();
    window.addEventListener('pagehide', disconnect);
    return () => {
      window.removeEventListener('pagehide', disconnect);
      disconnect();
    };
  }, [disconnect]);
  useEffect(() => {
    document.title = `${dirty ? '* ' : ''}${draft.name || t('addStyleTitle')} · xStyle`;
  }, [dirty, draft.name]);
  useEffect(
    () => () => {
      document.title = 'xStyle';
    },
    [],
  );
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const extensions = useMemo(() => {
    const size = Math.max(1, Math.min(16, settings['editor.tabSize']));
    const map = settings['editor.keyMap'];
    const keys =
      map === 'vim'
        ? vim()
        : map === 'emacs' || map === 'emacsy'
          ? emacs()
          : [];
    return [
      draft.type === 'less' ? less() : draft.type === 'sass' ? sass() : css(),
      Prec.high(keys),
      Prec.high(
        keymap.of([
          ...(settings['editor.smartIndent']
            ? []
            : [{ key: 'Enter', run: insertNewline }]),
        ]),
      ),
      linter(
        view =>
          issues(
            view.state,
            t('issues'),
            draft.type === 'css' ? t('unsupportedCSS') : undefined,
          ),
        {
          delay: Number(settings['editor.lintDelay']),
        },
      ),
      EditorState.languageData.of(() => [{ autocomplete: completions }]),
      colors,
      EditorState.allowMultipleSelections.of(true),
      EditorState.tabSize.of(size),
      indentUnit.of(
        settings['editor.indentWithTabs'] ? '\t' : ' '.repeat(size),
      ),
      EditorView.contentAttributes.of({ 'aria-label': t('sectionCode') }),
      ...(settings['editor.lineWrapping'] ? [EditorView.lineWrapping] : []),
    ];
  }, [settings, draft.type]);
  const mainExtensions = useMemo(
    () =>
      minimap
        ? [
            ...extensions,
            showMinimap.of({
              create: () => ({ dom: document.createElement('div') }),
              displayText: 'blocks',
            }),
          ]
        : extensions,
    [extensions, minimap],
  );
  async function format(view = editor.current?.view) {
    if (!view) return;
    const doc = view.state.doc;
    const insert = await beautify(doc.toString(), draft.type, settings);
    if (view.state.doc !== doc) return;
    view.dispatch({ changes: { from: 0, to: doc.length, insert } });
    view.focus();
  }
  async function save(closeAfter = false) {
    if (busy) return;
    if (!draft.code.trim()) return setError(t('fileTypeUnknown'));
    setBusy(true);
    setError('');
    let ok = false;
    try {
      const code =
        original && !headerPattern.test(draft.code)
          ? userStyle(draft, original)
          : draft.code;
      const savedId = await request({
        action: 'save',
        id,
        style: {
          ...draft,
          code,
          advanced: { item: draft.advanced.item, saved: draft.advanced.saved },
        },
      });
      if (id === undefined) {
        setId(savedId);
        history.replaceState(null, '', `?action=edit&id=${savedId}`);
      }
      setSaved(draft);
      await deleteDraft(key);
      Toast.success(t('saveComplete'));
      ok = true;
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
      if (ok && closeAfter) onClose();
    }
  }
  const isUserCssStyle = isUserCss(draft.code);
  const hasAdvanced = Object.keys(draft.advanced.item).length > 0;
  return (
    <SideSheet
      placement="right"
      visible
      onCancel={onClose}
      title={id ? t('editStyleHeading') : t('addStyleTitle')}
      width="calc(100vw - 120px)"
      keepDOM={false}
      className={sheetClass}
      footer={
        <div className="sheet-footer">
          <div className="tools">
            {dirty && stored === draft && (
              <Typography.Text type="tertiary" size="small">
                {t('draftSaved')}
              </Typography.Text>
            )}
            {ghost === 'active' && (
              <Typography.Text type="success" size="small">
                {t('GT_connected')}
              </Typography.Text>
            )}
          </div>
          <Space spacing={8}>
            <Button
              theme="light"
              type="tertiary"
              disabled={busy}
              onClick={ghost === 'off' ? connect : disconnect}
            >
              GhostText · {t(ghost === 'off' ? 'GT_connect' : 'GT_disconnect')}
            </Button>
            <Button
              theme="light"
              type="tertiary"
              disabled={busy}
              onClick={() => void save(false)}
            >
              {t('save')}
            </Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconSave />}
              loading={busy}
              onClick={() => void save(true)}
            >
              {t('saveAndClose')}
            </Button>
          </Space>
        </div>
      }
    >
      <form
        className="stack"
        onSubmit={e => {
          e.preventDefault();
          void save(false);
        }}
        onKeyDownCapture={e => {
          if (showShortcuts || !(e.target instanceof HTMLElement)) return;
          const key = shortcutKey(e.nativeEvent);
          if (!key) return;
          const action = bindings.rows.find(row => row.keys.includes(key))?.id;
          const view = e.target.closest('.cm-content')
            ? EditorView.findFromDOM(e.target)
            : null;
          if (!action) {
            // 已改鍵的指令不可再由 CodeMirror 內建配置觸發。
            if (view && bindings.rows.some(row => row.original.includes(key))) {
              e.preventDefault();
              e.stopPropagation();
            }
            return;
          }
          if (action === 'prevEditor' || action === 'nextEditor') {
            const editors = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(
                '.cm-content, textarea',
              ),
            ).filter(area => area.getClientRects().length);
            const index = editors.findIndex(area =>
              area.contains(e.target as Node),
            );
            if (index < 0 || editors.length < 2) return;
            e.preventDefault();
            e.stopPropagation();
            editors[
              (index + (action === 'prevEditor' ? -1 : 1) + editors.length) %
                editors.length
            ]!.focus();
            return;
          }
          if (action === 'save') {
            e.preventDefault();
            e.stopPropagation();
            if (!busy && !e.repeat) e.currentTarget.requestSubmit();
            return;
          }
          if (!view) return;
          e.preventDefault();
          e.stopPropagation();
          if (action === 'styleBeautify')
            void format(view).catch(reason => setError(String(reason)));
          else commands[action](view);
        }}
      >
        {error && <Banner type="danger" description={error} closeIcon={null} />}
        <div className="editor-layout">
          <div className="editor-main">
            <div className="code-panel">
              <div className="editor-surface">
                <div className="tools">
                  <Popconfirm
                    trigger="click"
                    position="bottomLeft"
                    visible={scopeOpen}
                    onVisibleChange={setScopeOpen}
                    title={t('addScope')}
                    okText={t('confirm')}
                    cancelText={t('cancel')}
                    onConfirm={addScope}
                    onCancel={() => setScopeOpen(false)}
                    okButtonProps={{ disabled: !condition.trim() }}
                    icon={null}
                    content={
                      <div
                        className="stack"
                        style={{ gap: 8, width: 300, maxWidth: '70vw' }}
                      >
                        <Select
                          aria-label={t('styleScope')}
                          value={scope}
                          style={{ width: '100%' }}
                          onChange={value =>
                            setScope(
                              String(
                                value,
                              ) as (typeof properties)[keyof typeof properties],
                            )
                          }
                          optionList={Object.values(properties).map(kind => ({
                            value: kind,
                            label: kind,
                          }))}
                        />
                        <Input
                          aria-label={scope}
                          value={condition}
                          onChange={setCondition}
                          onKeyDown={e => {
                            if (
                              e.key === 'Enter' &&
                              !e.nativeEvent.isComposing
                            ) {
                              e.preventDefault();
                              addScope();
                            }
                          }}
                        />
                      </div>
                    }
                  >
                    <Button
                      htmlType="button"
                      theme="light"
                      type="tertiary"
                      icon={<IconPlus />}
                      onClick={() => setScopeOpen(open => !open)}
                    >
                      {t('addScope')}
                    </Button>
                  </Popconfirm>
                  {(
                    [
                      'search',
                      'editGotoLine',
                      'undo',
                      'issues',
                      'foldAll',
                      'unfoldAll',
                      'selectNextOccurrence',
                    ] as const
                  ).map(key => (
                    <Button
                      key={key}
                      htmlType="button"
                      theme="light"
                      type="tertiary"
                      icon={
                        key === 'search' ? (
                          <IconSearch />
                        ) : key === 'issues' ? (
                          <IconAlertCircle />
                        ) : undefined
                      }
                      onClick={() => {
                        const view = editor.current?.view;
                        if (view) {
                          view.focus();
                          commands[key](view);
                        }
                      }}
                    >
                      {t(key)}
                      {key === 'issues' ? ` · ${problemCount}` : ''}
                    </Button>
                  ))}
                  <Button
                    htmlType="button"
                    theme="light"
                    type="tertiary"
                    onClick={() => {
                      setError('');
                      void format().catch(reason => setError(String(reason)));
                    }}
                  >
                    {t('styleBeautify')}
                  </Button>
                  <Button
                    htmlType="button"
                    theme="light"
                    type="tertiary"
                    icon={<IconHelpCircle />}
                    aria-haspopup="dialog"
                    onClick={() => setShowShortcuts(true)}
                  >
                    {t('shortcuts')}
                  </Button>
                  <Button
                    htmlType="button"
                    aria-pressed={minimap}
                    theme={minimap ? 'solid' : 'light'}
                    type={minimap ? 'primary' : 'tertiary'}
                    onClick={() => setMinimap(!minimap)}
                  >
                    {t('minimap')}
                  </Button>
                  <Button
                    htmlType="button"
                    theme="light"
                    type="tertiary"
                    onClick={e => {
                      const panel = e.currentTarget.closest('.editor-surface')!;
                      void (
                        document.fullscreenElement
                          ? document.exitFullscreen()
                          : panel.requestFullscreen()
                      ).catch(reason => Toast.error(String(reason)));
                    }}
                  >
                    {t('fullScreen')}
                  </Button>
                  <Modal
                    visible={showShortcuts}
                    getPopupContainer={() =>
                      (document.fullscreenElement as HTMLElement) ??
                      document.body
                    }
                    title={t('shortcuts')}
                    footer={null}
                    closeOnEsc
                    onCancel={() => setShowShortcuts(false)}
                    width="min(540px, 95vw)"
                    bodyStyle={{ maxHeight: '65vh', overflow: 'auto' }}
                  >
                    <ShortcutTable bindings={bindings} />
                  </Modal>
                </div>
                <CodeMirror
                  ref={editor}
                  onUpdate={update => {
                    setProblemCount(diagnosticCount(update.state));
                    const ws = socket.current;
                    if (
                      ws?.readyState === WebSocket.OPEN &&
                      (update.docChanged || update.selectionSet) &&
                      !update.transactions.some(tr =>
                        tr.annotation(Transaction.remote),
                      )
                    ) {
                      ws.send(outgoing(update.state, draft.name, draft.type));
                    }
                  }}
                  value={draft.code}
                  height="55vh"
                  theme={theme}
                  basicSetup={{
                    indentOnInput: settings['editor.smartIndent'],
                  }}
                  style={{ fontSize: settings['editor.fontSize'] }}
                  extensions={mainExtensions}
                  onChange={code => change({ code })}
                />
              </div>
            </div>
            {(!isUserCssStyle || hasAdvanced) && (
              <Collapse defaultActiveKey={['advanced']}>
                <Collapse.Panel
                  header={
                    isUserCssStyle
                      ? t('advancedTitle')
                      : t('advancedSectionCode')
                  }
                  itemKey="advanced"
                >
                  {isUserCssStyle ? (
                    <AdvancedValues
                      id="advanced"
                      advanced={draft.advanced}
                      change={advanced => change({ advanced })}
                    />
                  ) : (
                    <div id="advanced">
                      <AdvancedOptions
                        advanced={draft.advanced}
                        change={advanced => change({ advanced })}
                        limit={settings['editor.initAdvanced']}
                        extensions={extensions}
                        theme={theme}
                      />
                    </div>
                  )}
                </Collapse.Panel>
              </Collapse>
            )}
          </div>
          <aside className="editor-sidebar">
            <Card title={t('basicInfo')}>
              <div className="stack" style={{ gap: 12 }}>
                <div className="stack" style={{ gap: 10 }}>
                  <div className="field">
                    <span className="field-label">{t('styleName')}</span>
                    <div className="field-control">
                      <Input
                        aria-label={t('styleName')}
                        required
                        value={draft.name}
                        onChange={name => change({ name })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <span className="field-label">{t('styleType')}</span>
                    <div className="field-control">
                      <Select
                        aria-label={t('styleType')}
                        value={draft.type}
                        onChange={value =>
                          change({
                            type: String(value) as BasicStyle['type'],
                          })
                        }
                        optionList={[
                          { value: 'css', label: 'CSS' },
                          { value: 'less', label: 'Less' },
                          { value: 'sass', label: 'SCSS' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <span className="field-label">{t('styleAuthor')}</span>
                    <div className="field-control">
                      <Input
                        aria-label={t('styleAuthor')}
                        value={draft.author ?? ''}
                        onChange={author => change({ author })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <span className="field-label">Original MD5</span>
                    <div className="field-control">
                      <Input
                        aria-label="Original MD5"
                        value={draft.originalMd5 ?? ''}
                        onChange={originalMd5 => change({ originalMd5 })}
                      />
                    </div>
                  </div>
                  {(['url', 'updateUrl', 'md5Url'] as const).map((key, i) => (
                    <div className="field" key={key}>
                      <span className="field-label">
                        {['URL', 'Update URL', 'MD5 URL'][i]}
                      </span>
                      <div className="field-control">
                        <Input
                          aria-label={['URL', 'Update URL', 'MD5 URL'][i]}
                          type="url"
                          pattern="https?://.+"
                          required={key === 'updateUrl' && !!draft.autoUpdate}
                          value={draft[key] ?? ''}
                          onChange={value => change({ [key]: value })}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <Space wrap spacing={16}>
                  <Checkbox
                    checked={draft.enabled}
                    onChange={e => change({ enabled: !!e.target.checked })}
                  >
                    {t('enableStyleLabel')}
                  </Checkbox>
                  <Checkbox
                    checked={!!draft.autoUpdate}
                    onChange={e => change({ autoUpdate: !!e.target.checked })}
                  >
                    {t('autoUpdateLabel')}
                  </Checkbox>
                </Space>
              </div>
            </Card>
            <Card title={t('livePreview')}>
              <Preview key={id} id={id} draft={draft} insert={insert} />
            </Card>
          </aside>
        </div>
      </form>
    </SideSheet>
  );
}
