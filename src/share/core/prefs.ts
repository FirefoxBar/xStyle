import browser from 'webextension-polyfill';
import { defaults, type Settings } from './types';

export async function preferences(patch?: Partial<Settings>, legacy?: Storage) {
  const { sync, local } = browser.storage;
  const remote = await sync.get('settings').catch(() => null);
  const stored = remote?.settings ?? (await local.get('settings')).settings;
  const area = remote && (remote.settings || !stored) ? sync : local;
  const settings: Record<string, unknown> = {
    ...(stored as Partial<Settings>),
    ...patch,
  };
  let changed = !!patch;
  if (legacy) {
    for (const [key, fallback] of Object.entries(defaults)) {
      if (key in settings || typeof fallback === 'object') continue;
      const value = legacy.getItem(key);
      if (value === null) continue;
      if (typeof fallback === 'boolean' && !['true', 'false'].includes(value))
        continue;
      if (typeof fallback === 'number' && !Number.isFinite(Number(value)))
        continue;
      settings[key] =
        typeof fallback === 'boolean'
          ? value === 'true'
          : typeof fallback === 'number'
            ? Number(value)
            : value;
      changed = true;
    }
  }
  if (changed) await area.set({ settings });
  return { ...defaults, ...settings } as Settings;
}
