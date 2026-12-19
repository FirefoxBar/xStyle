import CodeMirror, { EditorState, EditorView, Transaction, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { discover, incoming, outgoing } from './ghost';
import { indentUnit } from '@codemirror/language';
import { css } from '@codemirror/lang-css';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Checkbox from '@douyinfe/semi-ui/lib/es/checkbox';
import { useEffect, useMemo, useRef, useState } from 'react';
import { request, t } from '@/share/pages/api';
import type { BasicStyle, SavedStyle, Settings } from '@/share/core/types';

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
  const [draft, setDraft] = useState<BasicStyle>(
    () =>
      style ?? {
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
  const dirty = useRef(false);
  const [error, setError] = useState('');
  function change(patch: Partial<BasicStyle>) {
    dirty.current = true;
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
    function warn(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pagehide', disconnect);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pagehide', disconnect);
      disconnect();
    };
  }, []);
  const extensions = useMemo(() => {
    const size = Math.max(1, Math.min(16, settings['editor.tabSize']));
    return [
      css(),
      EditorState.allowMultipleSelections.of(true),
      EditorState.tabSize.of(size),
      indentUnit.of(settings['editor.indentWithTabs'] ? '\t' : ' '.repeat(size)),
      EditorView.contentAttributes.of({ 'aria-label': t('sectionCode') }),
      ...(settings['editor.lineWrapping'] ? [EditorView.lineWrapping] : []),
    ];
  }, [settings]);
  const { item, saved } = draft.advanced;
  async function save() {
    if (!draft.code.trim()) return setError(t('fileTypeUnknown'));
    disconnect();
    setBusy(true);
    setError('');
    await request({ action: 'save', id: style?.id, style: { ...draft, advanced: { item, saved } } }).then(
      () => {
        dirty.current = false;
        location.replace('options.html');
      },
      (reason) => {
        setError(String(reason));
        setBusy(false);
      },
    );
  }
  return (
    <form
      className="stack"
      style={{ padding: 24 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <header>
        <h1>{style ? t('editStyleHeading') : t('addStyleTitle')}</h1>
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
      {!!Object.keys(item).length && (
        <fieldset className="tools">
          <legend>{t('advancedTitle')}</legend>
          {Object.entries(item).map(([key, field]) => {
            const set = (value: string) => change({ advanced: { item, saved: { ...saved, [key]: value } } });
            const current = saved[key] ?? ('default' in field ? field.default : (Object.keys(field.option)[0] ?? ''));
            return (
              <label key={key}>
                {field.title}{' '}
                {'option' in field ? (
                  <>
                    <select
                      value={Object.hasOwn(field.option, current) ? current : ''}
                      onChange={(e) => set(e.target.value)}
                    >
                      {Object.entries(field.option).map(([value, o]) => (
                        <option key={value} value={value}>
                          {o.title}
                        </option>
                      ))}
                      {field.type === 'image' && <option value="">{t('advancedEnterURL')}</option>}
                    </select>
                    {field.type === 'image' && !Object.hasOwn(field.option, current) && (
                      <input required value={current} onChange={(e) => set(e.target.value)} />
                    )}
                  </>
                ) : (
                  <input value={current} onChange={(e) => set(e.target.value)} />
                )}
              </label>
            );
          })}
        </fieldset>
      )}
      <CodeMirror
        ref={editor}
        onUpdate={(update) => {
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
        theme={dark ? 'dark' : 'light'}
        style={{ fontSize: settings['editor.fontSize'] }}
        extensions={extensions}
        onChange={(code) => change({ code })}
      />
    </form>
  );
}
