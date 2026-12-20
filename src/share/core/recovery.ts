import { t } from './i18n';
import type { BasicStyle, SavedStyle } from './types';

export type Draft = {
  key: string;
  id?: number;
  time: number;
  style: BasicStyle;
  original?: string;
};
export type Revision = { key: number; time: number; style: SavedStyle };

// 保留旧版可直接打开的 xstyle 数据库，还原数据不会随样式导出。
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
    tx.onabort = () =>
      reject(tx.error ?? new Error(t('errorRecoveryWriteFailed')));
  });
}

const DAY = 24 * 60 * 60 * 1000;
export const DRAFT_TTL = 3 * DAY;
export const TRASH_TTL = 7 * DAY;

export const saveDraft = (draft: Draft) =>
  access('drafts', true, store => {
    store.put(draft);
    const request = store.getAll();
    if (draft.id === undefined) return request;
    request.onsuccess = () => {
      const others = (request.result as Draft[])
        .filter(item => item.id === draft.id && item.key !== draft.key)
        .sort((a, b) => b.time - a.time);
      for (const item of others.slice(19)) store.delete(item.key);
    };
    return request;
  });
export const deleteDraft = (key: string) =>
  access('drafts', true, store => store.delete(key));
export const drafts = (): Promise<Draft[]> =>
  access('drafts', false, store => store.getAll());
export const versions = (): Promise<Revision[]> =>
  access('versions', false, store => store.getAll());
export const revision = (key: number): Promise<Revision | undefined> =>
  access('versions', false, store => store.get(key));

export async function cleanup(
  activeStyleIds: Iterable<number>,
  now = Date.now(),
) {
  const active = new Set(activeStyleIds);
  await access('drafts', true, store => {
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (now - (cursor.value as Draft).time > DRAFT_TTL) cursor.delete();
      cursor.continue();
    };
    return request;
  });
  await access('versions', true, store => {
    const request = store.openCursor();
    const latest = new Map<number, number>();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const { style, time } = cursor.value as Revision;
        if (!active.has(style.id)) {
          const previous = latest.get(style.id);
          if (previous === undefined || time > previous)
            latest.set(style.id, time);
        }
        cursor.continue();
        return;
      }
      for (const [id, time] of latest) {
        if (now - time <= TRASH_TTL) continue;
        const keys = store.index('style').getAllKeys(id);
        keys.onsuccess = () => {
          for (const key of keys.result) store.delete(key);
        };
      }
    };
    return request;
  });
}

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
