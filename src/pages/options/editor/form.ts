import type { AdvancedItem, BasicStyle } from '@/share/core/types';

export const advancedKeyPattern = /^[a-zA-Z0-9_-]+$/;

export interface AdvancedFormOption {
  uid: string;
  name: string;
  title: string;
  value: string;
}

export interface AdvancedFormItem {
  uid: string;
  type: AdvancedItem['type'];
  name: string;
  title: string;
  default?: string;
  choice?: string;
  numeric?: AdvancedItem['numeric'];
  option?: AdvancedFormOption[];
}

export interface EditorFormValues {
  name: string;
  type: BasicStyle['type'];
  author: string;
  originalMd5: string;
  url: string;
  updateUrl: string;
  md5Url: string;
  enabled: boolean;
  autoUpdate: boolean;
  advanced: {
    items: AdvancedFormItem[];
  };
}

export interface EditorFormPatch {
  name: string;
  type: BasicStyle['type'];
  author: string;
  originalMd5: string;
  url: string;
  updateUrl: string;
  md5Url: string;
  enabled: boolean;
  autoUpdate: boolean;
  advanced: BasicStyle['advanced'];
}

export interface AdvancedKeyEntry {
  name: string;
  option: Map<string, string>;
}

export type AdvancedKeyMap = Map<string, AdvancedKeyEntry>;

function newUid() {
  return crypto.randomUUID();
}

function toFormItem(name: string, field: AdvancedItem): AdvancedFormItem {
  const base = {
    uid: newUid(),
    type: field.type,
    name,
    title: field.title,
    ...(field.choice !== undefined ? { choice: field.choice } : {}),
    ...(field.numeric !== undefined ? { numeric: field.numeric } : {}),
  };
  if ('default' in field) return { ...base, default: field.default };
  return {
    ...base,
    option: Object.entries(field.option).map(([optionName, option]) => ({
      uid: newUid(),
      name: optionName,
      title: option.title,
      value: option.value,
    })),
  };
}

export function toFormValues(draft: BasicStyle): EditorFormValues {
  return {
    name: draft.name,
    type: draft.type,
    author: draft.author ?? '',
    originalMd5: draft.originalMd5 ?? '',
    url: draft.url ?? '',
    updateUrl: draft.updateUrl ?? '',
    md5Url: draft.md5Url ?? '',
    enabled: draft.enabled,
    autoUpdate: !!draft.autoUpdate,
    advanced: {
      items: Object.entries(draft.advanced.item).map(([name, field]) =>
        toFormItem(name, field),
      ),
    },
  };
}

export function createFormItem(
  type: AdvancedItem['type'],
  name: string,
): AdvancedFormItem {
  const base = { uid: newUid(), type, name, title: name };
  if (type === 'text' || type === 'color')
    return { ...base, default: type === 'color' ? '#000000' : '' };
  return {
    ...base,
    option: [{ uid: newUid(), name: 'item1', title: 'item1', value: '' }],
  };
}

export function createFormOption(name: string): AdvancedFormOption {
  return { uid: newUid(), name, title: name, value: '' };
}

export function nextAdvancedKey(
  values: readonly { name?: string }[],
  prefix = 'item',
) {
  const used = new Set(values.map(value => value.name));
  let index = 1;
  while (used.has(`${prefix}${index}`)) index++;
  return `${prefix}${index}`;
}

function uniqueKey(
  preferred: string,
  fallback: string | undefined,
  used: Set<string>,
  prefix = 'item',
) {
  let candidate = preferred.trim();
  if (!advancedKeyPattern.test(candidate) || used.has(candidate))
    candidate = fallback?.trim() ?? '';
  if (!advancedKeyPattern.test(candidate) || used.has(candidate)) {
    let index = 1;
    while (used.has(`${prefix}${index}`)) index++;
    candidate = `${prefix}${index}`;
  }
  used.add(candidate);
  return candidate;
}

export function fromFormValues(
  values: EditorFormValues,
  prevItems: readonly AdvancedFormItem[],
  prevSaved: Record<string, string>,
  prevKeys?: AdvancedKeyMap,
): { patch: EditorFormPatch; keys: AdvancedKeyMap } {
  const prevByUid = new Map(prevItems.map(item => [item.uid, item]));
  const prevNameByUid = new Map<string, string>();
  for (const prev of prevItems)
    prevNameByUid.set(
      prev.uid,
      prevKeys?.get(prev.uid)?.name ?? prev.name.trim(),
    );

  const usedItemKeys = new Set<string>();
  const keys: AdvancedKeyMap = new Map();
  const entries: {
    item: AdvancedFormItem;
    key: string;
    options: Map<string, string>;
  }[] = [];

  for (const item of values.advanced.items) {
    const key = uniqueKey(item.name, prevNameByUid.get(item.uid), usedItemKeys);
    const options = new Map<string, string>();
    if (item.option) {
      const usedOptionKeys = new Set<string>();
      const prevOptionKeys = prevKeys?.get(item.uid)?.option;
      for (const option of item.option) {
        options.set(
          option.uid,
          uniqueKey(
            option.name,
            prevOptionKeys?.get(option.uid),
            usedOptionKeys,
          ),
        );
      }
    }
    keys.set(item.uid, { name: key, option: options });
    entries.push({ item, key, options });
  }

  const saved = { ...prevSaved };
  const nextUids = new Set(entries.map(entry => entry.item.uid));

  // 先处理删除，再处理重命名，避免同一轮里删除后又被重命名写回。
  for (const prev of prevItems) {
    if (nextUids.has(prev.uid)) continue;
    const key = prevNameByUid.get(prev.uid);
    if (key !== undefined) delete saved[key];
  }

  for (const { item, key, options } of entries) {
    const prev = prevByUid.get(item.uid);
    if (!prev) continue;
    const prevKey = prevNameByUid.get(item.uid);
    if (
      prevKey !== undefined &&
      prevKey !== key &&
      Object.hasOwn(saved, prevKey)
    ) {
      const value = saved[prevKey]!;
      delete saved[prevKey];
      saved[key] = value;
    }

    if (
      'default' in prev &&
      'default' in item &&
      prev.default !== item.default &&
      saved[key] === prev.default
    )
      delete saved[key];

    if (prev.option && item.option) {
      const prevOptionByUid = new Map(
        prev.option.map(option => [option.uid, option]),
      );
      const nextOptionUids = new Set(item.option.map(option => option.uid));

      for (const oldOption of prev.option) {
        if (nextOptionUids.has(oldOption.uid)) continue;
        const oldName =
          prevKeys?.get(prev.uid)?.option.get(oldOption.uid) ??
          oldOption.name.trim();
        if (saved[key] === oldName) delete saved[key];
      }

      for (const option of item.option) {
        const oldOption = prevOptionByUid.get(option.uid);
        if (!oldOption) continue;
        const oldName =
          prevKeys?.get(prev.uid)?.option.get(oldOption.uid) ??
          oldOption.name.trim();
        const newName = options.get(option.uid);
        if (
          oldName !== newName &&
          newName !== undefined &&
          saved[key] === oldName
        )
          saved[key] = newName;
      }
    }
  }

  const itemRecord: Record<string, AdvancedItem> = {};
  for (const { item, key, options } of entries) {
    const common = {
      title: item.title,
      ...(item.choice !== undefined ? { choice: item.choice } : {}),
      ...(item.numeric !== undefined ? { numeric: item.numeric } : {}),
    };
    if (item.type === 'text' || item.type === 'color')
      itemRecord[key] = {
        ...common,
        type: item.type,
        default: item.default ?? '',
      };
    else
      itemRecord[key] = {
        ...common,
        type: item.type,
        option: Object.fromEntries(
          (item.option ?? []).flatMap(option => {
            const optionName = options.get(option.uid);
            return optionName === undefined
              ? []
              : [
                  [
                    optionName,
                    { title: option.title, value: option.value },
                  ] as const,
                ];
          }),
        ),
      };
  }

  return {
    patch: {
      name: values.name,
      type: values.type,
      author: values.author,
      originalMd5: values.originalMd5,
      url: values.url,
      updateUrl: values.updateUrl,
      md5Url: values.md5Url,
      enabled: values.enabled,
      autoUpdate: values.autoUpdate,
      advanced: { item: itemRecord, saved },
    },
    keys,
  };
}
