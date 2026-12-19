import {
  IconFolderOpen,
  IconPlus,
  IconRefresh,
  IconSearch,
} from '@douyinfe/semi-icons';
import {
  Button,
  Empty,
  Input,
  Select,
  Space,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import { cx } from '@emotion/css';
import { useEffect, useRef, useState } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';
import { type Comparison, request, type Snapshot, t } from '@/share/pages/api';
import Compare from './compare';
import StyleCard from './style-card';

function Styles({
  styles,
  settings,
  chooseFile,
  visible,
  onAdd,
  onEdit,
  onAdvanced,
}: Snapshot & {
  chooseFile: () => void;
  visible: boolean;
  onAdd: () => void;
  onEdit: (id: number) => void;
  onAdvanced: (id: number) => void;
}) {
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
    <section className={cx('section-styles', { 'in-visible': !visible })}>
      {review && <Compare {...review} />}
      <div className="page-header">
        <Typography.Title heading={2}>
          {t('manageHeading')} · {list.length}
        </Typography.Title>
        <Space wrap spacing={8}>
          {busy ? (
            <Button
              theme="light"
              type="warning"
              onClick={() => {
                stop.current = true;
              }}
            >
              {t('confirmStop')} · {progress}
            </Button>
          ) : (
            <Button
              theme="light"
              type="tertiary"
              icon={<IconRefresh />}
              disabled={!remote.length}
              onClick={() => update(remote)}
            >
              {t('updateAllStyles')}
            </Button>
          )}
          <Button
            theme="light"
            type="tertiary"
            icon={<IconFolderOpen />}
            onClick={chooseFile}
          >
            {t('installFromFile')}
          </Button>
          <Button
            icon={<IconPlus />}
            theme="solid"
            type="primary"
            onClick={onAdd}
          >
            {t('addStyleTitle')}
          </Button>
        </Space>
      </div>
      <div className="toolbar">
        <Input
          prefix={<IconSearch />}
          placeholder={t('search')}
          title={t('searchRegexp')}
          aria-label={t('search')}
          value={query}
          onChange={setQuery}
          showClear
          style={{ width: 320, maxWidth: '100%' }}
        />
        <Select
          aria-label={t('sortStyles')}
          value={order}
          style={{ width: 170 }}
          onChange={value =>
            void request({
              action: 'settings',
              patch: { 'manage.sort': String(value) },
            }).catch(report)
          }
          optionList={['Id', 'Name', 'Modified', 'Status'].map(key => ({
            value: key.toLowerCase(),
            label: t(`sortStylesBy${key}`),
          }))}
        />
        {invalid && (
          <Typography.Text type="danger" role="alert">
            {t('styleBadRegexp')}
          </Typography.Text>
        )}
      </div>
      {list.length ? (
        <div className="style-grid">
          {list.map(style => (
            <StyleCard
              key={style.id}
              style={style}
              busy={busy}
              update={() => update([style])}
              onEdit={() => onEdit(style.id)}
              onAdvanced={() => onAdvanced(style.id)}
            />
          ))}
        </div>
      ) : (
        <Empty description={t('noData')} />
      )}
    </section>
  );
}

export default withErrorBoundary(Styles);
