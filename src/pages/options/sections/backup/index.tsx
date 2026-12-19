import { IconFolderOpen, IconSave } from '@douyinfe/semi-icons';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { Button, Card, Space } from '@/share/components/ui';
import type { SavedStyle } from '@/share/core/types';
import { t } from '@/share/pages/api';
import { exportFile } from '../styles/style-card';

function Backup({
  styles,
  chooseFile,
  visible,
}: {
  styles: SavedStyle[];
  chooseFile: () => void;
  visible: boolean;
}) {
  return (
    <section className={`section-backup ${visible ? 'visible' : 'in-visible'}`}>
      <Card title={t('exportAndImport')}>
        <Space wrap spacing={8}>
          <Button
            icon={<IconSave />}
            onClick={() => exportFile('xStyle.json', styles)}
          >
            {t('bckpInstStyles')}
          </Button>
          <Button icon={<IconFolderOpen />} onClick={chooseFile}>
            {t('retrieveBckp')}
          </Button>
        </Space>
      </Card>
    </section>
  );
}

export default withErrorBoundary(Backup);
