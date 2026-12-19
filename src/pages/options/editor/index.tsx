import CodeMirror, { EditorState, EditorView, Transaction, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { discover, incoming, outgoing } from './ghost';
import AdvancedOptions from './advanced';
import { headerPattern, userStyle } from '@/share/core/userstyle';
import { indentUnit } from '@codemirror/language';
import { css } from '@codemirror/lang-css';
import { less } from '@codemirror/lang-less';
import { sass } from '@codemirror/lang-sass';
import { linter, openLintPanel, diagnosticCount } from '@codemirror/lint';
import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { copyLineDown, deleteLine, insertNewline, selectLine, undo, toggleBlockComment } from '@codemirror/commands';
import { gotoLine, openSearchPanel, selectNextOccurrence } from '@codemirror/search';
import { vim } from '@replit/codemirror-vim';
import { emacs } from '@replit/codemirror-emacs';
import { beautify, issues } from './tools';
import { editorTheme } from './theme';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Checkbox from '@douyinfe/semi-ui/lib/es/checkbox';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { request, t } from '@/share/pages/api';
import type { BasicStyle, SavedStyle, Settings } from '@/share/core/types';

function Shortcuts({ map }: { map: string }) {
  const [key, setKey] = useState('');
  const [command, setCommand] = useState('');
  const mod = /Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl';
  const rows = [
    [`${mod}+S`, 'save', t('save')],
    ['Alt+PageUp', 'prevEditor'],
    ['Alt+PageDown', 'nextEditor'],
    [`${mod}+F`, 'openSearchPanel', t('search')],
    [`${mod}+Z`, 'undo', t('undo')],
    [`${mod}+G`, 'jumpToLine', t('editGotoLine')],
    ...(map === 'default' ? [[`${mod}+J`, 'jumpToLine', t('editGotoLine')]] : []),
    ...(map === 'sublime'
      ? [
          [`${mod}+D`, 'selectNextOccurrence'],
          [`${mod}+L`, 'selectLine'],
          [`${mod}+Shift+D`, 'copyLineDown'],
          [`${mod}+Shift+K`, 'deleteLine'],
          [`${mod}+Shift+/`, 'toggleBlockComment'],
        ]
      : []),
  ];
  return (
    <details data-shortcuts>
      <summary>
        {t('cm_keyMap')} · {map}
      </summary>
      <div className="tools">
        <input
          type="search"
          aria-label={t('helpKeyMapHotkey')}
          placeholder={t('helpKeyMapHotkey')}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => {
            if (['Tab', 'Escape', 'Backspace', 'Delete'].includes(e.key)) return;
            e.preventDefault();
            const parts = [e.ctrlKey && 'Ctrl', e.metaKey && 'Cmd', e.altKey && 'Alt', e.shiftKey && 'Shift'];
            if (!['Control', 'Meta', 'Alt', 'Shift'].includes(e.key))
              parts.push(e.code === 'Slash' ? '/' : e.key.length === 1 ? e.key.toUpperCase() : e.key);
            setKey(parts.filter(Boolean).join('+'));
            setCommand('');
          }}
        />
        <input
          type="search"
          aria-label={t('helpKeyMapCommand')}
          placeholder={t('helpKeyMapCommand')}
          value={command}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          onChange={(e) => {
            setCommand(e.target.value);
            setKey('');
          }}
        />
      </div>
      <dl>
        {rows.map(([shortcut, name, label]) =>
          shortcut!.includes(key) && `${name} ${label ?? ''}`.toLowerCase().includes(command.toLowerCase()) ? (
            <div key={shortcut} className="tools">
              <dt>
                <kbd>{shortcut}</kbd>
              </dt>
              <dd>
                {name} {label}
              </dd>
            </div>
          ) : null,
        )}
      </dl>
    </details>
  );
}

export default function Editor({
  style,
  settings,
  dark,
  domain,
}: {
  style?: SavedStyle;
  settings: Settings;
  dark: boolean;
  domain: string;
}) {
  const [draft, setDraft] = useState<BasicStyle>(() =>
    style
      ? { ...style, code: style.code.replace(headerPattern, '') }
      : {
          name: domain,
          type: 'css',
          enabled: true,
          sections: [],
          lastModified: 0,
          advanced: { item: {}, saved: {} },
          code: domain ? `@-moz-document domain(${JSON.stringify(domain)}) {\n  \n}` : '',
        },
  );
  const [busy, setBusy] = useState(false);
  const [problemCount, setProblemCount] = useState(0);
  const themeId = settings['editor.theme'];
  const theme = useMemo(() => editorTheme(themeId, dark), [themeId, dark]);
  const [id, setId] = useState(style?.id);
  const [saved, setSaved] = useState(draft);
  const dirty = draft !== saved;
  const [error, setError] = useState('');
  function change(patch: Partial<BasicStyle>) {
    setDraft((previous) => ({ ...previous, ...patch }));
  }
  const editor = useRef<ReactCodeMirrorRef>(null);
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
      if (permission?.state === 'denied') throw new Error('請在瀏覽器設定中允許本機連線');
      const url = await discover(Number(settings['editor.gt.port']), signal);
      if (signal.aborted) return;
      const ws = new WebSocket(url);
      socket.current = ws;
      const timeout = setTimeout(() => fail('WebSocket 連線逾時'), 5000);
      signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
      ws.onopen = () => {
        clearTimeout(timeout);
        if (signal.aborted) return;
        setGhost('active');
        ws.send(outgoing(editor.current!.view!.state, draft.name, draft.type));
      };
      ws.onmessage = (event) => {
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
    if (location.hash === '#advanced') document.getElementById('advanced')?.scrollIntoView();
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
          : map === 'sublime'
            ? keymap.of([
                { key: 'Mod-d', run: selectNextOccurrence },
                { key: 'Mod-l', run: selectLine },
                { key: 'Mod-Shift-d', run: copyLineDown },
                { key: 'Mod-Shift-k', run: deleteLine },
                { key: 'Mod-Shift-/', run: toggleBlockComment },
              ])
            : [];
    return [
      draft.type === 'less' ? less() : draft.type === 'sass' ? sass() : css(),
      Prec.high(keys),
      Prec.high(
        keymap.of([
          { key: 'Mod-g', run: gotoLine },
          ...(map === 'default' ? [{ key: 'Mod-j', run: gotoLine }] : []),
          ...(settings['editor.smartIndent'] ? [] : [{ key: 'Enter', run: insertNewline }]),
        ]),
      ),
      linter((view) => issues(view.state, t('issues')), { delay: Number(settings['editor.lintDelay']) }),
      EditorState.allowMultipleSelections.of(true),
      EditorState.tabSize.of(size),
      indentUnit.of(settings['editor.indentWithTabs'] ? '\t' : ' '.repeat(size)),
      EditorView.contentAttributes.of({ 'aria-label': t('sectionCode') }),
      ...(settings['editor.lineWrapping'] ? [EditorView.lineWrapping] : []),
    ];
  }, [settings, draft.type]);
  async function format() {
    const view = editor.current?.view;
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
        style && headerPattern.test(style.code) && !headerPattern.test(draft.code)
          ? userStyle(draft, style.code)
          : draft.code;
      const savedId = await request({
        action: 'save',
        id,
        style: { ...draft, code, advanced: { item: draft.advanced.item, saved: draft.advanced.saved } },
      });
      if (id === undefined) {
        setId(savedId);
        history.replaceState(null, '', `?action=edit&id=${savedId}`);
      }
      setSaved(draft);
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
      onKeyDownCapture={(e) => {
        if (!(e.target instanceof HTMLElement) || e.target.closest('[data-shortcuts]')) return;
        if (e.altKey && (e.key === 'PageUp' || e.key === 'PageDown')) {
          const editors = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.cm-content, textarea')).filter(
            (area) => area.getClientRects().length,
          );
          const index = editors.findIndex((area) => area.contains(e.target as Node));
          if (index < 0 || editors.length < 2) return;
          e.preventDefault();
          e.stopPropagation();
          editors[(index + (e.key === 'PageUp' ? -1 : 1) + editors.length) % editors.length]!.focus();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (!busy) e.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <header>
        <h1>{id ? t('editStyleHeading') : t('addStyleTitle')}</h1>
        <div className="tools">
          {ghost === 'active' && <span role="status">{t('GT_connected')}</span>}
          <Button htmlType="button" disabled={busy} onClick={ghost === 'off' ? connect : disconnect}>
            GhostText · {t(ghost === 'off' ? 'GT_connect' : 'GT_disconnect')}
          </Button>
          <Button htmlType="button" onClick={() => location.replace('options.html')}>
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
          {t('styleName')} <input required value={draft.name} onChange={(e) => change({ name: e.target.value })} />
        </label>
        <select
          aria-label={t('sectionCode')}
          value={draft.type}
          onChange={(e) => change({ type: e.target.value as BasicStyle['type'] })}
        >
          <option value="css">CSS</option>
          <option value="less">Less</option>
          <option value="sass">SCSS</option>
        </select>
        <Checkbox checked={draft.enabled} onChange={(e) => change({ enabled: !!e.target.checked })}>
          {t('enableStyleLabel')}
        </Checkbox>
        <Checkbox checked={!!draft.autoUpdate} onChange={(e) => change({ autoUpdate: !!e.target.checked })}>
          {t('autoUpdateLabel')}
        </Checkbox>
      </div>
      <div className="tools">
        <label>
          {t('styleAuthor')} <input value={draft.author ?? ''} onChange={(e) => change({ author: e.target.value })} />
        </label>
        <label>
          Original MD5{' '}
          <input value={draft.originalMd5 ?? ''} onChange={(e) => change({ originalMd5: e.target.value })} />
        </label>
        {(['url', 'updateUrl', 'md5Url'] as const).map((key, i) => (
          <label key={key}>
            {['URL', 'Update URL', 'MD5 URL'][i]}{' '}
            <input
              type="url"
              pattern="https?://.+"
              required={key === 'updateUrl' && !!draft.autoUpdate}
              value={draft[key] ?? ''}
              onChange={(e) => change({ [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <Shortcuts map={settings['editor.keyMap']} />
      <AdvancedOptions
        advanced={draft.advanced}
        change={(advanced) => change({ advanced })}
        limit={settings['editor.initAdvanced']}
        extensions={extensions}
        theme={theme}
      />
      <div className="tools">
        {(
          [
            ['search', openSearchPanel],
            ['editGotoLine', gotoLine],
            ['undo', undo],
            ['issues', openLintPanel],
          ] as const
        ).map(([key, command]) => (
          <Button
            key={key}
            htmlType="button"
            onClick={() => {
              const view = editor.current?.view;
              if (view) {
                view.focus();
                command(view);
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
            void format().catch((reason) => setError(String(reason)));
          }}
        >
          {t('styleBeautify')}
        </Button>
      </div>
      <CodeMirror
        ref={editor}
        onUpdate={(update) => {
          setProblemCount(diagnosticCount(update.state));
          const ws = socket.current;
          if (
            ws?.readyState === WebSocket.OPEN &&
            (update.docChanged || update.selectionSet) &&
            !update.transactions.some((tr) => tr.annotation(Transaction.remote))
          ) {
            ws.send(outgoing(update.state, draft.name, draft.type));
          }
        }}
        value={draft.code}
        height="65vh"
        theme={theme}
        basicSetup={{ indentOnInput: settings['editor.smartIndent'] }}
        style={{ fontSize: settings['editor.fontSize'] }}
        extensions={extensions}
        onChange={(code) => change({ code })}
      />
    </form>
  );
}
