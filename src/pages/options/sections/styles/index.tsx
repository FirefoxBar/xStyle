import { IconPlus, IconSearch } from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { useEffect, useRef, useState } from 'react';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';
import { type Comparison, request, type Snapshot, t } from '@/share/pages/api';
import Compare from './compare';
import StyleCard from './style-card';

export default function Styles({
  styles,
  settings,
  chooseFile,
}: Snapshot & { chooseFile: () => void }) {
  const [query, setQuery] = useState('');
  const [progress, setProgress] = useState('');
  const [review, setReview] = useState<
    Comparison & { decide: (accept: boolean) => void }
  >();
  const cancel = useRef<() => void>();
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
      cancel.current?.();
    },
    [],
  );
  const busy = !!progress;
  const order = settings['manage.sort'];
  const pattern = /^\/(.+)\/([imu]*)$/.exec(query);
  let regexp: RegExp | undefined;
  let invalid = false;
  if (pattern) {
    try {
      regexp = new RegExp(pattern[1]!, pattern[2]);
    } catch {
      invalid = true;
    }
  }
  const search = query.toLowerCase();
  const list = invalid
    ? []
    : styles.filter(s =>
        [s.name, s.author, s.url, s.updateUrl, s.code].some(
          text =>
            text &&
            (regexp ? regexp.test(text) : text.toLowerCase().includes(search)),
        ),
      );
  list.sort((a, b) => {
    if (order === 'name') return a.name.localeCompare(b.name);
    if (order === 'modified') return b.lastModified - a.lastModified;
    if (order === 'status') return Number(b.enabled) - Number(a.enabled);
    return a.id - b.id;
  });
  async function update(batch: SavedStyle[]) {
    stop.current = false;
    let count = 0;
    let skipped = 0;
    const errors: string[] = [];
    for (const [index, { id, name }] of batch.entries()) {
      if (stop.current) break;
      setProgress(`${index + 1} / ${batch.length}`);
      try {
        const comparison = await request({ action: 'check', id });
        if (!comparison || stop.current) continue;
        const accepted = await new Promise<boolean>(decide => {
          cancel.current = () => decide(false);
          setReview({ ...comparison, decide });
        });
        cancel.current = undefined;
        setReview(undefined);
        if (!accepted) skipped++;
        else if (await request({ action: 'update', comparison })) count++;
      } catch (reason) {
        errors.push(
          `${name}：${reason instanceof Error ? reason.message : String(reason)}`,
        );
      }
    }
    if (errors.length) report(errors.join('\n'));
    else if (!stop.current && (!skipped || count))
      Toast.success(
        count
          ? `${t('updateCompleted')} ${count}`
          : t(
              batch.length === 1
                ? 'updateCheckSucceededNoUpdate'
                : 'updateAllCheckSucceededNoUpdate',
            ),
      );
    setProgress('');
  }
  const remote = styles.filter(s => s.updateUrl);
  return (
    <>
      {review && <Compare {...review} />}
      <header>
        <h1>
          {t('manageHeading')} · {list.length}
        </h1>
        <div className="tools">
          {busy ? (
            <Button
              onClick={() => {
                stop.current = true;
              }}
            >
              {t('confirmStop')} · {progress}
            </Button>
          ) : (
            <Button disabled={!remote.length} onClick={() => update(remote)}>
              {t('updateAllStyles')}
            </Button>
          )}
          <Button onClick={chooseFile}>{t('installFromFile')}</Button>
          <Button
            icon={<IconPlus />}
            theme="solid"
            onClick={() => location.assign('?action=add')}
          >
            {t('addStyleTitle')}
          </Button>
        </div>
      </header>
      <div className="tools">
        <Input
          prefix={<IconSearch />}
          placeholder={t('search')}
          title={t('searchRegexp')}
          aria-label={t('search')}
          value={query}
          onChange={setQuery}
          showClear
          style={{ maxWidth: 320 }}
        />
        {invalid && <span role="alert">{t('styleBadRegexp')}</span>}
        <select
          aria-label={t('sortStyles')}
          value={order}
          onChange={e =>
            request({
              action: 'settings',
              patch: { 'manage.sort': e.target.value },
            }).catch(report)
          }
        >
          {['Id', 'Name', 'Modified', 'Status'].map(key => (
            <option value={key.toLowerCase()} key={key}>
              {t(`sortStylesBy${key}`)}
            </option>
          ))}
        </select>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill,minmax(min(340px,100%),1fr))',
          gap: 16,
        }}
      >
        {list.map(style => (
          <StyleCard
            key={style.id}
            style={style}
            busy={busy}
            update={() => update([style])}
          />
        ))}
      </div>
    </>
  );
}
