import type { BasicStyle, SavedStyle } from './types';

export type Draft = {
  key: string;
  id?: number;
  time: number;
  style: BasicStyle;
  original?: string;
};
export type Revision = { key: number; time: number; style: SavedStyle };

// 保留舊版可直接開啟的 xstyle 資料庫，復原內容不隨樣式匯出。
async function access<T>(
  name: 'drafts' | 'versions',
  write: boolean,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('xstyle-recovery', 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('drafts', { keyPath: 'key' });
      open.result
        .createObjectStore('versions', { keyPath: 'key', autoIncrement: true })
        .createIndex('style', 'style.id');
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, write ? 'readwrite' : 'readonly');
    db.close();
    const result = run(tx.objectStore(name));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error ?? new Error('復原資料寫入失敗'));
  });
}

export const saveDraft = (draft: Draft) =>
  access('drafts', true, store => store.put(draft));
export const deleteDraft = (key: string) =>
  access('drafts', true, store => store.delete(key));
export const drafts = (): Promise<Draft[]> =>
  access('drafts', false, store => store.getAll());
export const versions = (): Promise<Revision[]> =>
  access('versions', false, store => store.getAll());
export const revision = (key: number): Promise<Revision | undefined> =>
  access('versions', false, store => store.get(key));

export function archive(styles: SavedStyle[]) {
  if (!styles.length) return;
  return access('versions', true, store => {
    for (const style of styles) {
      store.add({ time: Date.now(), style });
      const keys = store.index('style').getAllKeys(style.id);
      keys.onsuccess = () => {
        for (const key of keys.result.slice(0, -20)) store.delete(key);
      };
    }
    return store.count();
  });
}

export function purge(id: number) {
  return access('versions', true, store => {
    const keys = store.index('style').getAllKeys(id);
    keys.onsuccess = () => {
      for (const key of keys.result) store.delete(key);
    };
    return keys;
  });
}
