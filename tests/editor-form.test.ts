import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type EditorFormValues,
  fromFormValues,
  toFormValues,
} from '../src/pages/options/editor/form';
import type { BasicStyle } from '../src/share/core/types';

function makeStyle(): BasicStyle {
  return {
    name: 'Test',
    type: 'css',
    enabled: true,
    lastModified: 0,
    sections: [],
    code: 'body {}',
    advanced: {
      item: {
        accent: { type: 'color', title: 'Accent', default: '#ff0000' },
        caption: { type: 'text', title: 'Caption', default: 'hi' },
        gap: {
          type: 'text',
          title: 'Gap',
          default: '4px',
          numeric: { type: 'range', min: 0, max: 16, step: 1, units: 'px' },
        },
        layout: {
          type: 'dropdown',
          title: 'Layout',
          choice: 'small',
          option: {
            small: { title: 'Small', value: '1em' },
            large: { title: 'Large', value: '2em' },
          },
        },
        bg: {
          type: 'image',
          title: 'BG',
          option: { item1: { title: 'item1', value: 'a.png' } },
        },
      },
      saved: { accent: '#00ff00', layout: 'large' },
    },
  };
}

function roundTrip(style: BasicStyle) {
  const form = toFormValues(style);
  const first = fromFormValues(form, form.advanced.items, style.advanced.saved);
  return { form, first };
}

test('高级选项在数组与对象之间无损往返，并保留 numeric/choice', () => {
  const style = makeStyle();
  const { form, first } = roundTrip(style);
  assert.deepEqual(first.patch.advanced.item, style.advanced.item);
  assert.deepEqual(first.patch.advanced.saved, style.advanced.saved);
  assert.deepEqual(
    form.advanced.items.map(item => item.name),
    ['accent', 'caption', 'gap', 'layout', 'bg'],
  );
});

test('重命名高级项、选项与修改默认值会同步 saved', () => {
  const style = makeStyle();
  const { form, first } = roundTrip(style);
  const next: EditorFormValues = structuredClone(form);
  next.advanced.items[0]!.name = 'primary';
  next.advanced.items[0]!.default = '#000000';
  const layout = next.advanced.items[3]!;
  const option = layout.option![1]!;
  option.name = 'wide';
  const second = fromFormValues(
    next,
    form.advanced.items,
    first.patch.advanced.saved,
    first.keys,
  );
  assert.deepEqual(Object.keys(second.patch.advanced.item), [
    'primary',
    'caption',
    'gap',
    'layout',
    'bg',
  ]);
  assert.equal(second.patch.advanced.saved.primary, '#00ff00');
  assert.equal(second.patch.advanced.saved.accent, undefined);
  assert.equal(second.patch.advanced.saved.layout, 'wide');
});

test('删除项与删除选项会清理 saved，非法重名不会覆盖现有项', () => {
  const style = makeStyle();
  const { form, first } = roundTrip(style);

  const renamed: EditorFormValues = structuredClone(form);
  renamed.advanced.items[0]!.name = 'caption';
  const conflict = fromFormValues(
    renamed,
    form.advanced.items,
    first.patch.advanced.saved,
    first.keys,
  );
  assert.equal(Object.keys(conflict.patch.advanced.item).length, 5);

  const removed: EditorFormValues = structuredClone(form);
  removed.advanced.items = removed.advanced.items.filter(
    item => item.name !== 'accent',
  );
  const layout = removed.advanced.items.find(item => item.name === 'layout')!;
  layout.option = layout.option!.filter(option => option.name !== 'large');
  const cleaned = fromFormValues(
    removed,
    form.advanced.items,
    first.patch.advanced.saved,
    first.keys,
  );
  assert.equal(Object.hasOwn(cleaned.patch.advanced.item, 'accent'), false);
  assert.equal(cleaned.patch.advanced.saved.accent, undefined);
  assert.equal(cleaned.patch.advanced.saved.layout, undefined);
});
