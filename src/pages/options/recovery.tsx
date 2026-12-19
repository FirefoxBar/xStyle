import { IconDelete, IconEdit, IconRefresh } from '@douyinfe/semi-icons';
import {
  Button,
  Card,
  Empty,
  List,
  Modal,
  Select,
  Space,
  Typography,
} from '@douyinfe/semi-ui';
import { css } from '@emotion/css';
import { useEffect, useState } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { confirm } from '@/share/components/modal';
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

const listCard = css`
  .semi-card-body {
    padding: 0;
  }
`;

function Recovery({
  styles,
  visible,
  onOpenDraft,
}: {
  styles: SavedStyle[];
  visible: boolean;
  onOpenDraft: (key: string) => void;
}) {
  const [pending, setPending] = useState<Draft[]>([]);
  const [history, setHistory] = useState<Revision[]>([]);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ title: string; code: string }>();
  async function refresh() {
    const [work, records] = await Promise.all([drafts(), versions()]);
    setPending(work.sort((a, b) => b.time - a.time));
    setHistory(records.reverse());
  }
  useEffect(() => {
    void refresh().catch(report);
  }, [refresh]);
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
  function actions(record: Revision, deleted: boolean) {
    return (
      <Space wrap spacing={8}>
        <Button
          size="small"
          theme="light"
          type="tertiary"
          icon={<IconEdit />}
          onClick={() =>
            setPreview({ title: title(record), code: record.style.code })
          }
        >
          {t('viewCode')}
        </Button>
        <Button
          size="small"
          theme="light"
          type="tertiary"
          disabled={busy}
          onClick={() => {
            confirm({
              title: t('restoreVersion'),
              content: `${t('restoreVersion')} · ${title(record)}?`,
              onOk: () =>
                run(request({ action: 'restore', key: record.key, deleted })),
            });
          }}
        >
          {t('restoreVersion')}
        </Button>
        {deleted && (
          <Button
            size="small"
            theme="light"
            type="danger"
            icon={<IconDelete />}
            disabled={busy}
            onClick={() => {
              confirm({
                title: t('deleteForever'),
                content: `${t('deleteForever')} · ${title(record)}?`,
                okButtonProps: { type: 'danger' },
                onOk: () => run(purge(record.style.id)),
              });
            }}
          >
            {t('deleteForever')}
          </Button>
        )}
      </Space>
    );
  }
  return (
    <section
      className={`section-recovery ${visible ? 'visible' : 'in-visible'}`}
    >
      <div className="page-header">
        <Typography.Title heading={2}>{t('undo')}</Typography.Title>
        <Button
          theme="light"
          type="tertiary"
          icon={<IconRefresh />}
          disabled={busy}
          onClick={() => void refresh().catch(report)}
        >
          {t('cloudReload')}
        </Button>
      </div>
      <Card
        className={pending.length ? listCard : undefined}
        title={`${t('drafts')} · ${pending.length}`}
      >
        {pending.length ? (
          <List
            dataSource={pending}
            renderItem={item => (
              <List.Item
                key={item.key}
                main={
                  <Typography.Text
                    link={{
                      href: `?action=draft&key=${encodeURIComponent(item.key)}`,
                    }}
                    onClick={event => {
                      if (
                        event.button !== 0 ||
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      onOpenDraft(item.key);
                    }}
                  >
                    {title(item)}
                  </Typography.Text>
                }
                extra={
                  <Button
                    size="small"
                    theme="light"
                    type="danger"
                    icon={<IconDelete />}
                    disabled={busy}
                    onClick={() => {
                      confirm({
                        title: t('deleteStyleLabel'),
                        content: `${t('deleteForever')} · ${title(item)}?`,
                        okButtonProps: { type: 'danger' },
                        onOk: () => run(deleteDraft(item.key)),
                      });
                    }}
                  >
                    {t('deleteStyleLabel')}
                  </Button>
                }
              />
            )}
          />
        ) : (
          <Empty description={t('noData')} />
        )}
      </Card>
      <Card
        className={removed.size ? listCard : undefined}
        title={`${t('trash')} · ${removed.size}`}
      >
        {removed.size ? (
          <List
            dataSource={[...removed.values()]}
            renderItem={record => (
              <List.Item
                key={record.key}
                main={<Typography.Text>{title(record)}</Typography.Text>}
                extra={actions(record, true)}
              />
            )}
          />
        ) : (
          <Empty description={t('noData')} />
        )}
      </Card>
      <Card
        className={records.length ? listCard : undefined}
        title={`${t('revisions')} · ${records.length}`}
        headerExtraContent={
          <Select
            aria-label={t('styles')}
            value={selected}
            style={{ width: 180 }}
            onChange={value => setSelected(Number(value))}
            optionList={[
              { value: 0, label: t('allStyles') },
              ...styles.map(s => ({ value: s.id, label: s.name })),
            ]}
          />
        }
      >
        {records.length ? (
          <List
            dataSource={records}
            renderItem={record => (
              <List.Item
                key={record.key}
                main={<Typography.Text>{title(record)}</Typography.Text>}
                extra={actions(record, false)}
              />
            )}
          />
        ) : (
          <Empty description={t('noData')} />
        )}
      </Card>
      <Modal
        visible={!!preview}
        title={preview?.title}
        footer={null}
        width={720}
        onCancel={() => setPreview(undefined)}
        closeOnEsc
      >
        <pre className="code-preview">{preview?.code}</pre>
      </Modal>
    </section>
  );
}

export default withErrorBoundary(Recovery);
