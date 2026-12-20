import { t } from '../../../share/core/i18n';
import { archive } from '../../../share/core/recovery';
import { readStyle } from '../../../share/core/styles';
import type { SavedStyle } from '../../../share/core/types';

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('xstyle', 4);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('styles')) {
        request.result.createObjectStore('styles', {
          keyPath: 'id',
          autoIncrement: true,
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(t('errorDbClosePages')));
  });
}

export async function replaceStyles(
  select: (styles: SavedStyle[]) => (SavedStyle | undefined)[],
  change: (store: IDBObjectStore, previous: (SavedStyle | undefined)[]) => void,
) {
  const previous = select(await stylesTransaction());
  await archive(previous.filter((style): style is SavedStyle => !!style));
  await stylesTransaction((store, styles) => {
    // 备份与正式数据分属两个数据库；备份期间若内容发生变化，不可覆盖尚未备份的版本。
    if (JSON.stringify(select(styles)) !== JSON.stringify(previous))
      throw new Error(t('errorStylesChanged'));
    change(store, previous);
  });
}

export async function stylesTransaction(
  change?: (store: IDBObjectStore, styles: SavedStyle[]) => void,
) {
  const db = await open();
  return new Promise<SavedStyle[]>((resolve, reject) => {
    const transaction = db.transaction(
      'styles',
      change ? 'readwrite' : 'readonly',
    );
    db.close();
    const store = transaction.objectStore('styles');
    const request = store.getAll();
    let styles: SavedStyle[];
    request.onsuccess = () => {
      try {
        styles = request.result.map(readStyle);
        change?.(store, styles);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve(styles);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error(t('errorDbTransactionAborted')));
  });
}
