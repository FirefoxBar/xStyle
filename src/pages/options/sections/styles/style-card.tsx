import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import { IconEdit, IconDelete } from '@douyinfe/semi-icons';
import { request, t } from '@/share/pages/api';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';
import { userStyle } from '@/share/core/userstyle';

export function exportFile(data: SavedStyle | SavedStyle[], extension = 'json') {
  const json = extension === 'json';
  const text = json || Array.isArray(data) ? JSON.stringify(data, null, 2) : userStyle(data);
  const url = URL.createObjectURL(new Blob([text], { type: json ? 'application/json' : 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = Array.isArray(data) ? 'xStyle.json' : `${data.name}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StyleCard({ style, update, busy }: { style: SavedStyle; update: () => void; busy: boolean }) {
  const { id, name, enabled, sections } = style;
  const extension = `user.${style.type === 'sass' ? 'scss' : style.type}`;
  const scopes = new Set(
    sections.flatMap((s) => [
      ...s.urls,
      ...s.urlPrefixes,
      ...s.domains,
      ...s.regexps,
      ...s.exclude.map((x) => `− ${x}`),
    ]),
  );
  return (
    <Card
      title={name}
      headerExtraContent={
        <Switch
          aria-label={name}
          checked={enabled}
          onChange={(value) => request({ action: 'toggle', id, enabled: value }).catch(report)}
        />
      }
    >
      <div className="stack">
        <div>
          {[
            style.author,
            style.type.toUpperCase(),
            style.lastModified ? new Date(style.lastModified).toLocaleString() : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        <div>{Array.from(scopes).join(', ') || '*'}</div>
        {style.url && /^https?:\/\//i.test(style.url) && (
          <a href={style.url} target="_blank" rel="noreferrer" title={style.url}>
            {t('homepage')}
          </a>
        )}
        {style.updateUrl && (
          <div className="row">
            {t('autoUpdateLabel')}
            <Switch
              aria-label={`${name} · ${t('autoUpdateLabel')}`}
              checked={!!style.autoUpdate}
              onChange={(enabled) => request({ action: 'autoUpdate', id, enabled }).catch(report)}
            />
          </div>
        )}
        <div className="tools">
          <Button icon={<IconEdit />} onClick={() => location.assign(`?action=edit&id=${id}`)}>
            {t('editStyleLabel')}
          </Button>
          {style.updateUrl && (
            <Button disabled={busy} onClick={update}>
              {t('updateOneStyle')}
            </Button>
          )}
          {Object.keys(style.advanced.item).length > 0 && (
            <Button onClick={() => location.assign(`?action=edit&id=${id}#advanced`)}>{t('advancedTitle')}</Button>
          )}
          <Button
            type="danger"
            icon={<IconDelete />}
            aria-label={t('deleteStyleLabel')}
            onClick={() => {
              if (confirm(`${name}\n${t('deleteStyleConfirm')}`)) void request({ action: 'remove', id }).catch(report);
            }}
          />
        </div>
        <details>
          <summary>{t('export')}</summary>
          <div className="tools">
            <Button onClick={() => exportFile(style)}>{t('exportAs', ['JSON'])}</Button>
            <Button
              onClick={() => {
                try {
                  exportFile(style, extension);
                } catch (error) {
                  report(error);
                }
              }}
            >
              {t('exportAs', [extension])}
            </Button>
          </div>
        </details>
      </div>
    </Card>
  );
}
