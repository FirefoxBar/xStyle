import Button from '@douyinfe/semi-ui/lib/es/button';
import { useEffect, useState } from 'react';
import { report } from '@/share/components/semi-locale';
import {
  type Draft,
  deleteDraft,
  drafts,
  purge,
  type Revision,
  versions,
} from '@/share/core/recovery';
import type { SavedStyle } from '@/share/core/types';
import { request, t } from '@/share/pages/api';

export default function Recovery({ styles }: { styles: SavedStyle[] }) {
  const [pending, setPending] = useState<Draft[]>([]);
  const [history, setHistory] = useState<Revision[]>([]);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const [work, records] = await Promise.all([drafts(), versions()]);
    setPending(work.sort((a, b) => b.time - a.time));
    setHistory(records.reverse());
  }
  useEffect(() => {
    void refresh().catch(report);
  }, [styles]);
  function run(task: Promise<unknown>) {
    setBusy(true);
    void task
      .then(refresh)
      .catch(report)
      .finally(() => setBusy(false));
  }
  const active = new Set(styles.map(s => s.id));
  const removed = new Map<number, Revision>();
  for (const record of history) {
    const { id } = record.style;
    if (!active.has(id) && !removed.has(id)) removed.set(id, record);
  }
  const records = history.filter(
    ({ style }) => active.has(style.id) && (!selected || selected === style.id),
  );
  const title = ({ style, time }: Draft | Revision) =>
    `${style.name || t('addStyleTitle')} · ${new Date(time).toLocaleString()}`;
  function row(record: Revision, deleted: boolean) {
    return (
      <details key={record.key}>
        <summary>{title(record)}</summary>
        <div className="tools">
          <Button
            disabled={busy}
            onClick={() => {
              if (confirm(`${t('restoreVersion')} · ${title(record)}?`))
                run(request({ action: 'restore', key: record.key, deleted }));
            }}
          >
            {t('restoreVersion')}
          </Button>
          {deleted && (
            <Button
              disabled={busy}
              type="danger"
              onClick={() => {
                if (confirm(`${t('deleteForever')} · ${title(record)}?`))
                  run(purge(record.style.id));
              }}
            >
              {t('deleteForever')}
            </Button>
          )}
        </div>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{record.style.code}</pre>
      </details>
    );
  }
  return (
    <>
      <header>
        <h1>{t('undo')}</h1>
        <Button disabled={busy} onClick={() => void refresh().catch(report)}>
          {t('cloudReload')}
        </Button>
      </header>
      <h2>
        {t('drafts')} · {pending.length}
      </h2>
      {pending.map(item => (
        <div className="tools" key={item.key}>
          <a href={`?action=draft&key=${encodeURIComponent(item.key)}`}>
            {title(item)}
          </a>
          <Button
            disabled={busy}
            type="danger"
            onClick={() => {
              if (confirm(`${t('deleteForever')} · ${title(item)}?`))
                run(deleteDraft(item.key));
            }}
          >
            {t('deleteStyleLabel')}
          </Button>
        </div>
      ))}
      <h2>
        {t('trash')} · {removed.size}
      </h2>
      {[...removed.values()].map(record => row(record, true))}
      <div className="tools">
        <h2>
          {t('revisions')} · {records.length}
        </h2>
        <select
          aria-label={t('styles')}
          value={selected}
          onChange={e => setSelected(Number(e.target.value))}
        >
          <option value={0}>{t('allStyles')}</option>
          {styles.map(s => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      {records.map(record => row(record, false))}
    </>
  );
}
