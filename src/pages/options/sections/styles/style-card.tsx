import { IconChevronDown, IconDelete, IconEdit } from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Popover from '@douyinfe/semi-ui/lib/es/popover';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import { css } from '@emotion/css';
import { useState } from 'react';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';
import { shareStyle, userStyle } from '@/share/core/userstyle';
import { request, t } from '@/share/pages/api';

export function exportFile(filename: string, data: object | string) {
  const json = typeof data !== 'string';
  const text = json ? JSON.stringify(data, null, 2) : data;
  const url = URL.createObjectURL(
    new Blob([text], { type: json ? 'application/json' : 'text/plain' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportStyle({ style }: { style: SavedStyle }) {
  const [draft, setDraft] = useState(() => shareStyle(style));
  const extension = `user.${style.type === 'sass' ? 'scss' : style.type}`;
  return (
    <form
      className="stack"
      onSubmit={e => {
        e.preventDefault();
        const format = new FormData(e.currentTarget).get('format');
        try {
          if (format === 'json') exportFile(`${draft.name}.json`, draft);
          else
            exportFile(
              `${draft.name}.${extension}`,
              userStyle(draft, style.code),
            );
        } catch (error) {
          report(error);
        }
      }}
    >
      {(
        [
          ['name', t('styleName')],
          ['author', t('styleAuthor')],
          ['url', 'URL'],
          ['updateUrl', 'Update URL'],
          ['md5Url', 'MD5 URL'],
          ['originalMd5', 'Original MD5'],
        ] as const
      ).map(([key, label]) => (
        <label className="row" key={key}>
          {label}
          <input
            required={key === 'name'}
            type={key.toLowerCase().endsWith('url') ? 'url' : 'text'}
            value={draft[key] ?? ''}
            onChange={e => setDraft({ ...draft, [key]: e.target.value })}
          />
        </label>
      ))}
      <div className="tools">
        <select name="format" aria-label={t('export')}>
          <option value="json">{t('exportAs', ['JSON'])}</option>
          <option value={extension}>{t('exportAs', [extension])}</option>
        </select>
        <Button htmlType="submit">{t('export')}</Button>
      </div>
      <Button
        htmlType="button"
        onClick={() => exportFile(`${style.name}.backup.json`, style)}
      >
        {t('backupStyle')}
      </Button>
    </form>
  );
}

export default function StyleCard({
  style,
  update,
  busy,
}: {
  style: SavedStyle;
  update: () => void;
  busy: boolean;
}) {
  const { id, name, enabled, sections } = style;
  const [expanded, setExpanded] = useState(false);
  const scopes = Array.from(
    new Set(
      sections.flatMap(s => [
        ...s.urls,
        ...s.urlPrefixes,
        ...s.domains,
        ...s.regexps,
        ...s.exclude.map(x => `− ${x}`),
      ]),
    ),
  );
  return (
    <Card
      style={{ minHeight: 280, minWidth: 0 }}
      title={name}
      headerExtraContent={
        <Switch
          aria-label={name}
          checked={enabled}
          onChange={value =>
            request({ action: 'toggle', id, enabled: value }).catch(report)
          }
        />
      }
    >
      <div className="stack">
        <div>
          {[
            style.author,
            style.type.toUpperCase(),
            style.lastModified
              ? new Date(style.lastModified).toLocaleString()
              : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        {scopes.length ? (
          <Popover
            trigger="click"
            position="bottomLeft"
            content={({ initialFocusRef }) => (
              <section
                ref={initialFocusRef}
                tabIndex={0}
                aria-label={t('styleScope')}
                className={css`
                  width: min(420px, calc(100vw - 40px));
                  max-height: min(360px, 40vh);
                  box-sizing: border-box;
                  overflow: auto;
                  overscroll-behavior: contain;
                  overflow-wrap: anywhere;
                  padding: 12px 16px;
                `}
              >
                <strong>
                  {t('styleScope')} · {scopes.length}
                </strong>
                <ul
                  style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}
                >
                  {scopes.map(scope => (
                    <li key={scope}>{scope}</li>
                  ))}
                </ul>
              </section>
            )}
          >
            <button
              type="button"
              aria-label={`${name} · ${t('styleScope')} (${scopes.length})`}
              className={css`
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto auto;
                align-items: center;
                gap: 6px;
                width: 100%;
                min-height: 40px;
                padding: 0;
                border: 0;
                background: transparent;
                color: inherit;
                font: inherit;
                text-align: start;
                cursor: pointer;
                &:hover,
                &[aria-expanded='true'] {
                  color: var(--semi-color-primary);
                }
                > span:first-child {
                  display: -webkit-box;
                  -webkit-box-orient: vertical;
                  -webkit-line-clamp: 2;
                  overflow: hidden;
                  overflow-wrap: anywhere;
                  line-height: 20px;
                }
              `}
            >
              <span>{scopes.join(', ')}</span>
              <span>{scopes.length}</span>
              <IconChevronDown />
            </button>
          </Popover>
        ) : (
          <div style={{ minHeight: 40 }}>*</div>
        )}
        {style.url && /^https?:\/\//i.test(style.url) && (
          <a
            href={style.url}
            target="_blank"
            rel="noreferrer"
            title={style.url}
          >
            {t('homepage')}
          </a>
        )}
        {style.updateUrl && (
          <div className="row">
            {t('autoUpdateLabel')}
            <Switch
              aria-label={`${name} · ${t('autoUpdateLabel')}`}
              checked={!!style.autoUpdate}
              onChange={enabled =>
                request({ action: 'autoUpdate', id, enabled }).catch(report)
              }
            />
          </div>
        )}
        <div className="tools">
          <Button
            icon={<IconEdit />}
            onClick={() => location.assign(`?action=edit&id=${id}`)}
          >
            {t('editStyleLabel')}
          </Button>
          {style.updateUrl && (
            <Button disabled={busy} onClick={update}>
              {t('updateOneStyle')}
            </Button>
          )}
          {Object.keys(style.advanced.item).length > 0 && (
            <Button
              onClick={() => location.assign(`?action=edit&id=${id}#advanced`)}
            >
              {t('advancedTitle')}
            </Button>
          )}
          <Button
            type="danger"
            icon={<IconDelete />}
            aria-label={t('deleteStyleLabel')}
            onClick={() => {
              if (confirm(`${name}\n${t('deleteStyleConfirm')}`))
                void request({ action: 'remove', id }).catch(report);
            }}
          />
        </div>
        <details onToggle={e => setExpanded(e.currentTarget.open)}>
          <summary>{t('export')}</summary>
          {expanded && <ExportStyle key={style.lastModified} style={style} />}
        </details>
      </div>
    </Card>
  );
}
