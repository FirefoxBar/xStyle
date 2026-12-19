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
import Button from '@douyinfe/semi-ui/lib/es/button';
import Checkbox from '@douyinfe/semi-ui/lib/es/checkbox';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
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

export default function Editor({
  work,
  style,
  settings,
  dark,
  domain,
}: {
  work?: Draft;
  style?: SavedStyle;
  settings: Settings;
  dark: boolean;
  domain: string;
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
  }, []);
  useEffect(() => {
    document.title = `${dirty ? '* ' : ''}${draft.name || t('addStyleTitle')} · xStyle`;
  }, [dirty, draft.name]);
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
  async function save() {
    if (busy) return;
    if (!draft.code.trim()) return setError(t('fileTypeUnknown'));
    setBusy(true);
    setError('');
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
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="stack"
      style={{ padding: 24 }}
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
      onSubmit={e => {
        e.preventDefault();
        void save();
      }}
    >
      <header>
        <h1>{id ? t('editStyleHeading') : t('addStyleTitle')}</h1>
        <div className="tools">
          {dirty && stored === draft && (
            <span role="status">{t('draftSaved')}</span>
          )}
          {ghost === 'active' && <span role="status">{t('GT_connected')}</span>}
          <Button
            htmlType="button"
            disabled={busy}
            onClick={ghost === 'off' ? connect : disconnect}
          >
            GhostText · {t(ghost === 'off' ? 'GT_connect' : 'GT_disconnect')}
          </Button>
          <Button
            htmlType="button"
            onClick={() => location.replace('options.html')}
          >
            {t('openManage')}
          </Button>
          <Button htmlType="submit" theme="solid" loading={busy}>
            {t('save')}
          </Button>
        </div>
      </header>
      {error && <div role="alert">{error}</div>}
      <div className="tools">
        <label>
          {t('styleName')}{' '}
          <input
            required
            value={draft.name}
            onChange={e => change({ name: e.target.value })}
          />
        </label>
        <select
          aria-label={t('sectionCode')}
          value={draft.type}
          onChange={e => change({ type: e.target.value as BasicStyle['type'] })}
        >
          <option value="css">CSS</option>
          <option value="less">Less</option>
          <option value="sass">SCSS</option>
        </select>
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
      </div>
      <div className="tools">
        <label>
          {t('styleAuthor')}{' '}
          <input
            value={draft.author ?? ''}
            onChange={e => change({ author: e.target.value })}
          />
        </label>
        <label>
          Original MD5{' '}
          <input
            value={draft.originalMd5 ?? ''}
            onChange={e => change({ originalMd5: e.target.value })}
          />
        </label>
        {(['url', 'updateUrl', 'md5Url'] as const).map((key, i) => (
          <label key={key}>
            {['URL', 'Update URL', 'MD5 URL'][i]}{' '}
            <input
              type="url"
              pattern="https?://.+"
              required={key === 'updateUrl' && !!draft.autoUpdate}
              value={draft[key] ?? ''}
              onChange={e => change({ [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <Preview key={id} id={id} draft={draft} insert={insert} />
      {isUserCss(draft.code) ? (
        <AdvancedValues
          advanced={draft.advanced}
          change={advanced => change({ advanced })}
        />
      ) : (
        <AdvancedOptions
          advanced={draft.advanced}
          change={advanced => change({ advanced })}
          limit={settings['editor.initAdvanced']}
          extensions={extensions}
          theme={theme}
        />
      )}
      <div className="tools">
        <label>
          {t('styleScope')}{' '}
          <select
            value={scope}
            onChange={e => setScope(e.target.value as typeof scope)}
          >
            {Object.values(properties).map(kind => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
        </label>
        <input
          aria-label={scope}
          value={condition}
          onChange={e => setCondition(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (condition.trim()) insert();
            }
          }}
        />
        <Button
          htmlType="button"
          disabled={!condition.trim()}
          onClick={() => insert()}
        >
          {t('advancedAdd')}
        </Button>
      </div>
      <div className="editor-surface">
        <div className="tools">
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
            onClick={() => {
              setError('');
              void format().catch(reason => setError(String(reason)));
            }}
          >
            {t('styleBeautify')}
          </Button>
          <Button
            htmlType="button"
            aria-haspopup="dialog"
            onClick={() => setShowShortcuts(true)}
          >
            {t('shortcuts')}
          </Button>
          <Button
            htmlType="button"
            aria-pressed={minimap}
            theme={minimap ? 'solid' : 'light'}
            onClick={() => setMinimap(!minimap)}
          >
            {t('minimap')}
          </Button>
          <Button
            htmlType="button"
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
              (document.fullscreenElement as HTMLElement) ?? document.body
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
              !update.transactions.some(tr => tr.annotation(Transaction.remote))
            ) {
              ws.send(outgoing(update.state, draft.name, draft.type));
            }
          }}
          value={draft.code}
          height="65vh"
          theme={theme}
          basicSetup={{ indentOnInput: settings['editor.smartIndent'] }}
          style={{ fontSize: settings['editor.fontSize'] }}
          extensions={mainExtensions}
          onChange={code => change({ code })}
        />
      </div>
    </form>
  );
}
