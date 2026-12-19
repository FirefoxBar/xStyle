import {
  Button,
  Empty,
  SideSheet,
  Space,
  Spin,
  Toast,
} from '@douyinfe/semi-ui';
import { css } from '@emotion/css';
import { lazy, Suspense, useState } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { report } from '@/share/components/semi-locale';
import type { BasicStyle, SavedStyle } from '@/share/core/types';
import { request, t } from '@/share/pages/api';

const AdvancedValues = lazy(() =>
  import('../../editor/advanced').then(({ AdvancedValues }) => ({
    default: AdvancedValues,
  })),
);

const sheetClass = css`
  .semi-sidesheet-inner {
    width: 100vw;
    max-width: 560px;
  }
`;

function AdvancedSheet({
  style,
  onClose,
}: {
  style?: SavedStyle;
  onClose: () => void;
}) {
  const [advanced, setAdvanced] = useState<BasicStyle['advanced']>(
    () => style?.advanced ?? { item: {}, saved: {} },
  );
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!style || busy) return;
    setBusy(true);
    try {
      await request({
        action: 'save',
        id: style.id,
        style: { ...style, advanced },
      });
      Toast.success(t('saveComplete'));
      onClose();
    } catch (reason) {
      report(reason);
    } finally {
      setBusy(false);
    }
  }
  return (
    <SideSheet
      placement="right"
      visible
      onCancel={onClose}
      title={
        style ? `${t('advancedTitle')} · ${style.name}` : t('advancedTitle')
      }
      width="100vw"
      keepDOM={false}
      className={sheetClass}
      footer={
        style ? (
          <div className="sheet-footer">
            <div />
            <Space spacing={8}>
              <Button
                theme="light"
                type="tertiary"
                disabled={busy}
                onClick={onClose}
              >
                {t('cancel')}
              </Button>
              <Button
                theme="solid"
                type="primary"
                loading={busy}
                onClick={() => void save()}
              >
                {t('save')}
              </Button>
            </Space>
          </div>
        ) : null
      }
    >
      {style ? (
        <Suspense fallback={<Spin />}>
          <AdvancedValues
            advanced={advanced}
            change={next => setAdvanced(previous => ({ ...previous, ...next }))}
          />
        </Suspense>
      ) : (
        <Empty description={t('noData')} />
      )}
    </SideSheet>
  );
}

export default withErrorBoundary(AdvancedSheet);
