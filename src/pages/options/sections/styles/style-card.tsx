import Button from '@douyinfe/semi-ui/lib/es/button';
import Card from '@douyinfe/semi-ui/lib/es/card';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import { IconEdit, IconDelete } from '@douyinfe/semi-icons';
import { request, t } from '@/share/pages/api';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';

export function exportFile(data: SavedStyle | SavedStyle[]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = Array.isArray(data) ? 'xStyle.json' : `${data.name}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function StyleCard({ style, update, busy }: { style: SavedStyle; update: () => void; busy: boolean }) {
  const { id, name, enabled, sections } = style;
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
        <div className="tools">
          <Button icon={<IconEdit />} onClick={() => location.assign(`?action=edit&id=${id}`)}>
            {t('editStyleLabel')}
          </Button>
          {style.updateUrl && (
            <Button disabled={busy} onClick={update}>
              {t('updateOneStyle')}
            </Button>
          )}
          <Button onClick={() => exportFile(style)}>{t('export')}</Button>
          <Button
            type="danger"
            icon={<IconDelete />}
            aria-label={t('deleteStyleLabel')}
            onClick={() => {
              if (confirm(`${name}\n${t('deleteStyleConfirm')}`)) void request({ action: 'remove', id }).catch(report);
            }}
          />
        </div>
      </div>
    </Card>
  );
}
