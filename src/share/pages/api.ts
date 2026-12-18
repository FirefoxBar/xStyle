import browser from 'webextension-polyfill';
import type { BasicStyle, SavedStyle, Settings } from '../core/types';

export type Applied = { id: number; css: string; origin: 'AUTHOR' };
export type FrameRequest = { action: 'apply'; html: boolean; applied: Applied[] };
export type Management =
  | { action: 'list' }
  | { action: 'settings'; patch: Partial<Settings> }
  | { action: 'remove'; id: number }
  | { action: 'toggle'; id: number; enabled: boolean }
  | { action: 'save'; style: BasicStyle; id?: number }
  | { action: 'parse'; text: string; filename: string }
  | { action: 'import'; styles: BasicStyle[] };

export type Snapshot = { styles: SavedStyle[]; settings: Settings };
export function t(key: string, args?: string[]) {
  return browser.i18n.getMessage(key, args) || key;
}

type Result<T> = T extends FrameRequest
  ? { applied: Applied[]; error?: string }
  : T extends { action: 'list' }
    ? Snapshot
    : T extends { action: 'parse' }
      ? BasicStyle[]
      : void;

export async function request<T extends Management | FrameRequest>(message: T): Promise<Result<T>> {
  const response = (await browser.runtime.sendMessage(message)) as { ok: boolean; error?: string; value: Result<T> };
  if (!response?.ok) throw new Error(response?.error ?? 'xStyle：背景未回應');
  return response.value;
}
