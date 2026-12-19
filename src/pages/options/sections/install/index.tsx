import { css } from '@emotion/css';
import { lazy, Suspense } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import {
  Button,
  Card,
  Checkbox,
  Collapse,
  Input,
  SideSheet,
  Space,
  Spin,
  Tag,
  Typography,
} from '@/share/components/ui';
import type { BasicStyle, SavedStyle } from '@/share/core/types';
import { type InstallSource, t } from '@/share/pages/api';

const AdvancedValues = lazy(() =>
  import('../../editor/advanced').then(({ AdvancedValues }) => ({
    default: AdvancedValues,
  })),
);

const sheetClass = css`
  .semi-sidesheet-inner {
    width: 100vw;
    max-width: 800px;
  }
`;

function InstallSheet({
  visible,
  step,
  source,
  batch,
  website,
  existing,
  busy,
  onCancel,
  onDownload,
  onSave,
  onBatchChange,
}: {
  visible: boolean;
  step: 'download' | 'confirm';
  source: InstallSource;
  batch: BasicStyle[];
  website?: { id?: number };
  existing: (SavedStyle | undefined)[];
  busy: boolean;
  onCancel: () => void;
  onDownload: () => void;
  onSave: () => void;
  onBatchChange: (batch: BasicStyle[]) => void;
}) {
  const title =
    step === 'download'
      ? t('styleInstall', [source.name || source.code])
      : `${t('importLabel')} · ${batch.length}`;
  return (
    <SideSheet
      placement="right"
      visible={visible}
      onCancel={onCancel}
      title={title}
      width="100vw"
      keepDOM={false}
      className={sheetClass}
      footer={
        <div className="sheet-footer">
          <div />
          <Space spacing={8}>
            <Button
              theme="light"
              type="tertiary"
              disabled={busy}
              onClick={onCancel}
            >
              {t('confirmNo')}
            </Button>
            {step === 'download' ? (
              <Button
                theme="solid"
                type="primary"
                loading={busy}
                onClick={onDownload}
              >
                {t('confirmYes')}
              </Button>
            ) : (
              <Button
                theme="solid"
                type="primary"
                loading={busy}
                onClick={onSave}
              >
                {t('importLabel')}
              </Button>
            )}
          </Space>
        </div>
      }
    >
      {step === 'download' ? (
        <div className="stack">
          <Typography.Paragraph>
            {t('styleInstall', [source.name || source.code])}
          </Typography.Paragraph>
          <Typography.Text type="tertiary" code>
            {source.code}
          </Typography.Text>
          {source.md5Url && (
            <Typography.Text type="tertiary" code>
              {source.md5Url}
            </Typography.Text>
          )}
        </div>
      ) : (
        <div className="stack">
          {batch.map((s, i) => (
            <Card key={`${s.name}-${i}`} title={s.name}>
              <div className="stack" style={{ gap: 12 }}>
                {existing[i] && (
                  <div>
                    <Tag color="orange">
                      {t('replace')}：{existing[i].name}
                    </Tag>
                  </div>
                )}
                {[s.url, s.updateUrl, s.md5Url].filter(Boolean).length > 0 && (
                  <div className="stack" style={{ gap: 4 }}>
                    {[s.url, s.updateUrl, s.md5Url].map(url =>
                      url ? (
                        <Typography.Text
                          key={url}
                          type="tertiary"
                          size="small"
                          ellipsis={{ showTooltip: true }}
                        >
                          {url}
                        </Typography.Text>
                      ) : null,
                    )}
                  </div>
                )}
                {website && (
                  <div
                    className="stack"
                    style={{
                      gap: 12,
                      opacity: busy ? 0.6 : 1,
                      pointerEvents: busy ? 'none' : undefined,
                    }}
                  >
                    <div className="field">
                      <span className="field-label">{t('styleName')}</span>
                      <div className="field-control">
                        <Input
                          aria-label={t('styleName')}
                          required
                          value={s.name}
                          onChange={name =>
                            onBatchChange(
                              batch.map((item, j) =>
                                j === i ? { ...item, name } : item,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                    <Checkbox
                      checked={s.enabled}
                      onChange={e =>
                        onBatchChange(
                          batch.map((item, j) =>
                            j === i
                              ? { ...item, enabled: !!e.target.checked }
                              : item,
                          ),
                        )
                      }
                    >
                      {t('styleEnabledLabel')}
                    </Checkbox>
                    <Checkbox
                      checked={!!s.autoUpdate}
                      onChange={e =>
                        onBatchChange(
                          batch.map((item, j) =>
                            j === i
                              ? { ...item, autoUpdate: !!e.target.checked }
                              : item,
                          ),
                        )
                      }
                    >
                      {t('autoUpdateLabel')}
                    </Checkbox>
                    {Object.keys(s.advanced.item).length > 0 && (
                      <Suspense fallback={<Spin />}>
                        <AdvancedValues
                          advanced={s.advanced}
                          change={advanced =>
                            onBatchChange(
                              batch.map((item, j) =>
                                j === i ? { ...item, advanced } : item,
                              ),
                            )
                          }
                        />
                      </Suspense>
                    )}
                  </div>
                )}
                <Collapse>
                  <Collapse.Panel header={t('sectionCode')} itemKey="code">
                    <pre className="code-preview">{s.code}</pre>
                  </Collapse.Panel>
                </Collapse>
              </div>
            </Card>
          ))}
        </div>
      )}
    </SideSheet>
  );
}

export default withErrorBoundary(InstallSheet);
