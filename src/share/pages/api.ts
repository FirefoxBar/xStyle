import browser from 'webextension-polyfill';
import type { BasicStyle, SavedStyle, Settings } from '../core/types';

export type Applied = { id: number; css: string; origin: 'AUTHOR' };
export type Preview = Pick<SavedStyle, 'id' | 'sections'>;
export type FrameRequest = {
  action: 'apply';
  html: boolean;
  applied: Applied[];
  preview?: Preview;
};
export type Comparison = { old: SavedStyle; next: BasicStyle };
export type InstallSource = {
  code: string;
  name?: string;
  url?: string;
  md5Url?: string;
};
export type InstallRequest =
  | { action: 'install'; source: InstallSource }
  | { action: 'freestyler'; name?: string }
  | { action: 'usoInstalled' };
export type Management =
  | { action: 'list' }
  | { action: 'download'; source: InstallSource }
  | { action: 'check'; id: number }
  | { action: 'update'; comparison: Comparison }
  | { action: 'preview'; style: BasicStyle }
  | { action: 'settings'; patch: Partial<Settings> }
  | { action: 'remove'; id: number }
  | { action: 'restore'; key: number; deleted: boolean }
  | { action: 'toggle'; id: number; enabled: boolean }
  | { action: 'autoUpdate'; id: number; enabled: boolean }
  | { action: 'save'; style: BasicStyle; id?: number }
  | { action: 'parse'; text: string; filename: string }
  | { action: 'import'; styles: BasicStyle[] };

export type Snapshot = { styles: SavedStyle[]; settings: Settings };
export function t(key: string, args?: string[]) {
  return browser.i18n.getMessage(key, args) || key;
}

type Result<T> = T extends FrameRequest
  ? { applied: Applied[]; error?: string }
  : T extends { action: 'check' }
    ? Comparison | undefined
    : T extends { action: 'preview' }
      ? BasicStyle['sections']
      : T extends { action: 'list' }
        ? Snapshot
        : T extends { action: 'save' }
          ? number
          : T extends { action: 'import' }
            ? number[]
            : T extends { action: 'download' }
              ? BasicStyle
              : T extends { action: 'update' | 'usoInstalled' }
                ? boolean
                : T extends { action: 'parse' }
                  ? BasicStyle[]
                  : undefined;

export async function request<
  T extends Management | FrameRequest | InstallRequest,
>(message: T): Promise<Result<T>> {
  const response = (await browser.runtime.sendMessage(message)) as {
    ok: boolean;
    error?: string;
    value: Result<T>;
  };
  if (!response?.ok) throw new Error(response?.error ?? 'xStyle：背景未回應');
  return response.value;
}
