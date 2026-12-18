import CodeMirror, { EditorState, EditorView } from '@uiw/react-codemirror';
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
    setDraft({ ...draft, ...patch });
  }
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const extensions = useMemo(() => {
    const size = Math.max(1, Math.min(16, settings['editor.tabSize']));
    return [
      css(),
      EditorState.tabSize.of(size),
      indentUnit.of(settings['editor.indentWithTabs'] ? '\t' : ' '.repeat(size)),
      EditorView.contentAttributes.of({ 'aria-label': t('sectionCode') }),
      ...(settings['editor.lineWrapping'] ? [EditorView.lineWrapping] : []),
    ];
  }, [settings]);
  const { item, saved } = draft.advanced;
  async function save() {
    if (!draft.code.trim()) return setError(t('fileTypeUnknown'));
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
