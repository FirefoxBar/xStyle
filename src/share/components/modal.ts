import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { t } from '../pages/api';

export function confirm(
  options: Parameters<typeof Modal.confirm>[0],
): ReturnType<typeof Modal.confirm> {
  return Modal.confirm({
    okText: t('confirm'),
    cancelText: t('cancel'),
    ...options,
  });
}

export function warning(
  options: Parameters<typeof Modal.warning>[0],
): ReturnType<typeof Modal.warning> {
  return Modal.warning({
    okText: t('confirm'),
    ...options,
  });
}

export { Modal };
