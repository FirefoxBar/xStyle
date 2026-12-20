import type { Extension } from '@codemirror/state';
import { IconDelete } from '@douyinfe/semi-icons';
import {
  Button,
  Input,
  Select,
  Tag,
  TextArea,
  Typography,
} from '@douyinfe/semi-ui';
import CodeMirror from '@uiw/react-codemirror';
import { type ReactNode, useEffect, useState } from 'react';
import { ColorSwatch } from '@/share/components/color-swatch';
import { report } from '@/share/components/semi-locale';
import type { AdvancedItem, BasicStyle } from '@/share/core/types';
import { t } from '@/share/pages/api';

type Advanced = BasicStyle['advanced'];

const typeTags = {
  text: { label: 'advancedTypeText', color: 'blue' },
  color: { label: 'advancedTypeColor', color: 'orange' },
  dropdown: { label: 'advancedTypeDropdown', color: 'purple' },
  image: { label: 'advancedTypeImage', color: 'green' },
} as const;

function nextKey(values: object) {
  let index = 1;
  while (Object.hasOwn(values, `item${index}`)) index++;
  return `item${index}`;
}

function rename<T>(values: Record<string, T>, key: string, name?: string) {
  return Object.fromEntries(
    Object.entries(values).flatMap(([k, v]) =>
      k !== key ? [[k, v]] : name ? [[name, v]] : [],
    ),
  );
}

function AdvField({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className ? `adv-field ${className}` : 'adv-field'}>
      <span className="adv-label">{label}</span>
      {children}
    </div>
  );
}

function KeyInput({
  name,
  values,
  update,
  comment = false,
}: {
  name: string;
  values: object;
  update: (name: string) => void;
  comment?: boolean;
}) {
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  const duplicate = value !== name && Object.hasOwn(values, value);
  const invalid = !/^[a-zA-Z0-9_-]+$/.test(value) || duplicate;
  const input = (
    <Input
      aria-label={t('advancedName')}
      placeholder={t('advancedName')}
      value={value}
      style={{
        borderColor: invalid ? 'var(--semi-color-danger)' : undefined,
      }}
      onChange={setValue}
      onBlur={() => {
        if (value === name) return;
        if (invalid) {
          setValue(name);
          return;
        }
        update(value);
      }}
    />
  );
  if (comment)
    return (
      <div className="adv-key">
        <span className="adv-comment">{'/*[['}</span>
        {input}
        <span className="adv-comment">{']]*/'}</span>
      </div>
    );
  return <AdvField label={t('advancedName')}>{input}</AdvField>;
}

interface Props {
  advanced: Advanced;
  change: (advanced: Advanced) => void;
  limit: number;
  extensions: Extension[];
  theme: 'dark' | 'light' | Extension;
}

export function AdvancedValues({
  advanced: { item, saved },
  change,
  id,
}: Pick<Props, 'advanced' | 'change'> & { id?: string }) {
  const set = (key: string, value: string) =>
    change({ item, saved: { ...saved, [key]: value } });
  if (!Object.keys(item).length) return null;
  return (
    <div id={id} className="stack" style={{ gap: 10 }}>
      {Object.entries(item).map(([key, field]) => {
        const current = Object.hasOwn(saved, key)
          ? saved[key]!
          : 'default' in field
            ? field.default
            : (field.choice ?? Object.keys(field.option)[0] ?? '');
        return (
          <div className="adv-value-row" key={key}>
            <span className="adv-value-label">{field.title}</span>
            <div className="adv-value-control">
              {'option' in field ? (
                <>
                  <Select
                    aria-label={field.title}
                    value={Object.hasOwn(field.option, current) ? current : ''}
                    style={{ flex: '1 1 200px', minWidth: 140 }}
                    onChange={value => set(key, String(value))}
                    optionList={[
                      ...Object.entries(field.option).map(([name, o]) => ({
                        value: name,
                        label: o.title,
                      })),
                      ...(field.type === 'image'
                        ? [{ value: '', label: t('advancedEnterURL') }]
                        : []),
                    ]}
                  />
                  {field.type === 'image' && (
                    <>
                      {!Object.hasOwn(field.option, current) && (
                        <Input
                          aria-label={t('advancedEnterURL')}
                          required
                          value={current}
                          style={{ flex: '1 1 200px', minWidth: 140 }}
                          onChange={value => set(key, value)}
                        />
                      )}
                      <label className="adv-file">
                        <span>{t('advancedSelectFile')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () =>
                              set(key, String(reader.result));
                            reader.onerror = () => report(reader.error);
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Input
                    aria-label={field.title}
                    type={field.numeric?.type ?? 'text'}
                    min={field.numeric?.min ?? undefined}
                    max={field.numeric?.max ?? undefined}
                    step={field.numeric?.step ?? undefined}
                    value={current}
                    style={{ flex: '1 1 200px', minWidth: 140 }}
                    onChange={value => set(key, value)}
                  />
                  {field.numeric && (
                    <Typography.Text type="tertiary">
                      {current}
                      {field.numeric.units}
                    </Typography.Text>
                  )}
                  {field.type === 'color' && (
                    <ColorSwatch
                      value={current}
                      label={field.title}
                      onChange={value => set(key, value)}
                    />
                  )}
                </>
              )}
            </div>
            <div className="adv-actions">
              <Button
                htmlType="button"
                theme="light"
                type="tertiary"
                onClick={() => change({ item, saved: rename(saved, key) })}
              >
                {t('advancedDefault')}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AdvancedOptions({
  advanced: { item, saved },
  change,
  limit,
  extensions,
  theme,
}: Props) {
  function add(type: AdvancedItem['type']) {
    const name = nextKey(item);
    const field: AdvancedItem =
      type === 'text' || type === 'color'
        ? { type, title: name, default: type === 'color' ? '#000000' : '' }
        : {
            type,
            title: name,
            option: { item1: { title: 'item1', value: '' } },
          };
    change({ item: { ...item, [name]: field }, saved });
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="advanced-defs">
        {Object.entries(item).map(([key, field]) => {
          const put = (next: AdvancedItem, selection = saved) =>
            change({ item: { ...item, [key]: next }, saved: selection });
          return (
            <div className="advanced-block" key={key}>
              <div className="adv-item-row">
                <Tag
                  className="adv-type"
                  color={typeTags[field.type].color}
                  size="small"
                >
                  {t(typeTags[field.type].label)}
                </Tag>
                <KeyInput
                  comment
                  name={key}
                  values={item}
                  update={name =>
                    change({
                      item: rename(item, key, name),
                      saved: rename(saved, key, name),
                    })
                  }
                />
                <Input
                  prefix={t('advancedDisplayName')}
                  aria-label={t('advancedDisplayName')}
                  required
                  value={field.title}
                  onChange={title => put({ ...field, title })}
                />
                {'default' in field ? (
                  <div className="adv-default">
                    <Input
                      prefix={t('advancedDefault')}
                      aria-label={t('advancedDefault')}
                      required={field.type === 'color'}
                      value={field.default}
                      onChange={value =>
                        put(
                          { ...field, default: value },
                          saved[key] === field.default
                            ? rename(saved, key)
                            : saved,
                        )
                      }
                    />
                    {field.type === 'color' && (
                      <ColorSwatch
                        value={field.default}
                        label={t('advancedDefault')}
                        onChange={value =>
                          put(
                            { ...field, default: value },
                            saved[key] === field.default
                              ? rename(saved, key)
                              : saved,
                          )
                        }
                      />
                    )}
                  </div>
                ) : (
                  <div className="adv-default adv-default-empty" />
                )}
                <Button
                  htmlType="button"
                  theme="light"
                  type="danger"
                  icon={<IconDelete />}
                  aria-label={t('advancedDelete')}
                  onClick={() =>
                    change({
                      item: rename(item, key),
                      saved: rename(saved, key),
                    })
                  }
                />
              </div>
              {'option' in field && (
                <div className="adv-options">
                  {Object.entries(field.option).map(([name, o]) => {
                    const replace = (value: typeof o) =>
                      put({
                        ...field,
                        option: { ...field.option, [name]: value },
                      });
                    return (
                      <div className="adv-row" key={name}>
                        <KeyInput
                          name={name}
                          values={field.option}
                          update={next =>
                            put(
                              {
                                ...field,
                                option: rename(field.option, name, next),
                              },
                              saved[key] === name
                                ? { ...saved, [key]: next }
                                : saved,
                            )
                          }
                        />
                        <AdvField label={t('advancedDisplayName')}>
                          <Input
                            aria-label={t('advancedDisplayName')}
                            required
                            value={o.title}
                            onChange={title => replace({ ...o, title })}
                          />
                        </AdvField>
                        {field.type === 'dropdown' &&
                        Object.keys(item).length <= limit ? (
                          <div className="adv-field adv-field-code">
                            <span className="adv-label">
                              {t('sectionCode')}
                            </span>
                            <CodeMirror
                              width="100%"
                              maxHeight="160px"
                              extensions={extensions}
                              theme={theme}
                              value={o.value}
                              onChange={value => replace({ ...o, value })}
                            />
                          </div>
                        ) : field.type === 'image' ? (
                          <AdvField label={t('advancedEnterURL')}>
                            <Input
                              aria-label={t('advancedEnterURL')}
                              value={o.value}
                              onChange={value => replace({ ...o, value })}
                            />
                          </AdvField>
                        ) : (
                          <AdvField label={t('sectionCode')}>
                            <TextArea
                              aria-label={t('sectionCode')}
                              value={o.value}
                              onChange={value => replace({ ...o, value })}
                            />
                          </AdvField>
                        )}
                        <div className="adv-actions">
                          <Button
                            htmlType="button"
                            theme="light"
                            type="danger"
                            disabled={Object.keys(field.option).length === 1}
                            onClick={() =>
                              put(
                                {
                                  ...field,
                                  option: rename(field.option, name),
                                },
                                saved[key] === name
                                  ? rename(saved, key)
                                  : saved,
                              )
                            }
                          >
                            {t('advancedDelete')}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  <div className="adv-add-row">
                    <Button
                      htmlType="button"
                      theme="light"
                      type="tertiary"
                      onClick={() => {
                        const name = nextKey(field.option);
                        put({
                          ...field,
                          option: {
                            ...field.option,
                            [name]: { title: name, value: '' },
                          },
                        });
                      }}
                    >
                      {t('advancedAdd')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div className="tools">
          {(['text', 'color', 'dropdown', 'image'] as const).map(type => (
            <Button
              key={type}
              htmlType="button"
              theme="light"
              type="tertiary"
              onClick={() => add(type)}
            >
              {t(`advancedAdd${type[0]!.toUpperCase() + type.slice(1)}`)}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
