import {
  IconActivity,
  IconClock,
  IconDelete,
  IconDownload,
  IconEdit,
  IconExternalOpen,
  IconMaximize2,
  IconMore,
  IconRefresh,
  IconSetting,
  IconTickCircle,
  IconUser,
} from '@douyinfe/semi-icons';
import { css } from '@emotion/css';
import { useState } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { confirm } from '@/share/components/modal';
import { report } from '@/share/components/semi-locale';
import {
  Button,
  Card,
  Dropdown,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from '@/share/components/ui';
import type { SavedStyle } from '@/share/core/types';
import { shareStyle, userStyle } from '@/share/core/userstyle';
import { request, t } from '@/share/pages/api';

const cardStyle = css`
  .semi-card-header {
    padding: 12px;
  }
  .semi-card-body {
    padding: 12px;
  }
`;

const scopeTags = css`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
  .semi-tag {
    max-width: 100%;
  }
  .semi-tag-content {
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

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

function ExportStyle({
  style,
  onDone,
}: {
  style: SavedStyle;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(() => shareStyle(style));
  const [format, setFormat] = useState('json');
  const extension = `user.${style.type === 'sass' ? 'scss' : style.type}`;
  return (
    <form
      className="stack"
      onSubmit={e => {
        e.preventDefault();
        try {
          if (format === 'json') exportFile(`${draft.name}.json`, draft);
          else
            exportFile(
              `${draft.name}.${extension}`,
              userStyle(draft, style.code),
            );
          onDone();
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
        <div className="field" key={key}>
          <span className="field-label">{label}</span>
          <div className="field-control">
            <Input
              aria-label={label}
              required={key === 'name'}
              type={key.toLowerCase().endsWith('url') ? 'url' : 'text'}
              value={draft[key] ?? ''}
              onChange={value => setDraft({ ...draft, [key]: value })}
            />
          </div>
        </div>
      ))}
      <div className="tools">
        <Select
          aria-label={t('export')}
          value={format}
          onChange={value => setFormat(String(value))}
          style={{ width: 180 }}
          optionList={[
            { label: t('exportAs', ['JSON']), value: 'json' },
            { label: t('exportAs', [extension]), value: extension },
          ]}
        />
        <Button htmlType="submit" theme="solid" type="primary">
          {t('export')}
        </Button>
        <Button
          htmlType="button"
          theme="light"
          type="tertiary"
          onClick={() => exportFile(`${style.name}.backup.json`, style)}
        >
          {t('backupStyle')}
        </Button>
      </div>
    </form>
  );
}

function StyleCard({
  style,
  update,
  busy,
}: {
  style: SavedStyle;
  update: () => void;
  busy: boolean;
}) {
  const { id, name, enabled, sections } = style;
  const [exportOpen, setExportOpen] = useState(false);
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
      className={cardStyle}
      style={{ minWidth: 0 }}
      title={
        <span className="card-title">
          <span>{name}</span>
          {style.url && /^https?:\/\//i.test(style.url) && (
            <Tooltip content={t('homepage')}>
              <a
                className="homepage-link"
                href={style.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`${t('homepage')} · ${name}`}
              >
                <IconExternalOpen />
              </a>
            </Tooltip>
          )}
        </span>
      }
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
      <div className="stack" style={{ gap: 12 }}>
        {scopes.length ? (
          <div className={scopeTags}>
            {scopes.map(scope => (
              <Tag key={scope} color="grey" size="small" shape="circle">
                {scope}
              </Tag>
            ))}
          </div>
        ) : (
          <Typography.Text type="tertiary">*</Typography.Text>
        )}
        <div className="card-footer-row">
          <div className="meta-icons">
            <span className="meta-type">{style.type.toUpperCase()}</span>
            {style.author && (
              <Tooltip content={style.author}>
                <span
                  className="meta-icon"
                  role="img"
                  aria-label={`${t('styleAuthor')}: ${style.author}`}
                >
                  <IconUser />
                </span>
              </Tooltip>
            )}
            {style.lastModified && (
              <Tooltip content={new Date(style.lastModified).toLocaleString()}>
                <span
                  className="meta-icon"
                  role="img"
                  aria-label={new Date(style.lastModified).toLocaleString()}
                >
                  <IconActivity />
                </span>
              </Tooltip>
            )}
          </div>
          <Space wrap spacing={8}>
            <Button
              theme="light"
              type="tertiary"
              icon={<IconEdit />}
              onClick={() => location.assign(`?action=edit&id=${id}`)}
            >
              {t('editStyleLabel')}
            </Button>
            {style.updateUrl && (
              <Button
                theme="light"
                type="tertiary"
                icon={<IconRefresh />}
                disabled={busy}
                onClick={update}
              >
                {t('updateOneStyle')}
              </Button>
            )}
            {Object.keys(style.advanced.item).length > 0 && (
              <Button
                theme="light"
                type="tertiary"
                icon={<IconSetting />}
                onClick={() =>
                  location.assign(`?action=edit&id=${id}#advanced`)
                }
              >
                {t('advancedTitle')}
              </Button>
            )}
            <Dropdown
              trigger="click"
              position="bottomRight"
              menu={[
                ...(style.updateUrl
                  ? [
                      {
                        node: 'item' as const,
                        name: t('autoUpdateLabel'),
                        icon: style.autoUpdate ? (
                          <IconTickCircle
                            style={{ color: 'var(--semi-color-primary)' }}
                          />
                        ) : (
                          <IconMaximize2 />
                        ),
                        onClick: () =>
                          void request({
                            action: 'autoUpdate',
                            id,
                            enabled: !style.autoUpdate,
                          }).catch(report),
                      },
                    ]
                  : []),
                {
                  node: 'item' as const,
                  name: t('export'),
                  icon: <IconDownload />,
                  onClick: () => setExportOpen(true),
                },
                { node: 'divider' as const },
                {
                  node: 'item' as const,
                  name: t('deleteStyleLabel'),
                  icon: <IconDelete />,
                  type: 'danger' as const,
                  onClick: () => {
                    confirm({
                      title: t('deleteStyleLabel'),
                      content: `${name} · ${t('deleteStyleConfirm')}`,
                      okButtonProps: { type: 'danger' },
                      onOk: () =>
                        request({ action: 'remove', id }).catch(report),
                    });
                  },
                },
              ]}
            >
              <Button
                theme="light"
                type="tertiary"
                icon={<IconMore />}
                aria-label={`${t('cloudFileAction')} · ${name}`}
              />
            </Dropdown>
          </Space>
        </div>
      </div>
      <Modal
        visible={exportOpen}
        title={t('export')}
        footer={null}
        width={520}
        onCancel={() => setExportOpen(false)}
        closeOnEsc
      >
        {exportOpen && (
          <ExportStyle style={style} onDone={() => setExportOpen(false)} />
        )}
      </Modal>
    </Card>
  );
}

export default withErrorBoundary(StyleCard);
