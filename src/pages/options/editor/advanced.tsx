import type { Extension } from '@codemirror/state';
import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useState } from 'react';
import { report } from '@/share/components/semi-locale';
import {
  Button,
  Collapse,
  Input,
  Select,
  TextArea,
  Typography,
} from '@/share/components/ui';
import type { AdvancedItem, BasicStyle } from '@/share/core/types';
import { t } from '@/share/pages/api';

type Advanced = BasicStyle['advanced'];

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

function KeyInput({
  name,
  values,
  update,
}: {
  name: string;
  values: object;
  update: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  const duplicate = value !== name && Object.hasOwn(values, value);
  const invalid = !/^[a-zA-Z0-9_-]+$/.test(value) || duplicate;
  return (
    <div className="field">
      <span className="field-label">{t('advancedName')}</span>
      <div className="field-control">
        <Input
          aria-label={t('advancedName')}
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
      </div>
    </div>
  );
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
}: Pick<Props, 'advanced' | 'change'>) {
  const set = (key: string, value: string) =>
    change({ item, saved: { ...saved, [key]: value } });
  if (!Object.keys(item).length) return null;
  return (
    <div id="advanced" className="stack" style={{ gap: 12 }}>
      {Object.entries(item).map(([key, field]) => {
        const current = Object.hasOwn(saved, key)
          ? saved[key]!
          : 'default' in field
            ? field.default
            : (field.choice ?? Object.keys(field.option)[0] ?? '');
        return (
          <div className="advanced-block" key={key}>
            <Typography.Title heading={6}>{field.title}</Typography.Title>
            {'option' in field ? (
              <div className="stack" style={{ gap: 8 }}>
                <div className="tools">
                  <Select
                    aria-label={field.title}
                    value={Object.hasOwn(field.option, current) ? current : ''}
                    style={{ width: 260 }}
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
                  <Button
                    htmlType="button"
                    theme="light"
                    type="tertiary"
                    onClick={() => change({ item, saved: rename(saved, key) })}
                  >
                    {t('advancedDefault')}
                  </Button>
                </div>
                {field.type === 'image' && (
                  <div className="tools">
                    {!Object.hasOwn(field.option, current) && (
                      <Input
                        aria-label={t('advancedEnterURL')}
                        required
                        value={current}
                        style={{ flex: '1 1 220px' }}
                        onChange={value => set(key, value)}
                      />
                    )}
                    <div className="tools">
                      <span>{t('advancedSelectFile')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => set(key, String(reader.result));
                          reader.onerror = () => report(reader.error);
                          reader.readAsDataURL(file);
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="tools">
                <Input
                  aria-label={field.title}
                  type={field.numeric?.type ?? 'text'}
                  min={field.numeric?.min ?? undefined}
                  max={field.numeric?.max ?? undefined}
                  step={field.numeric?.step ?? undefined}
                  value={current}
                  style={{ width: 220 }}
                  onChange={value => set(key, value)}
                />
                {field.numeric && (
                  <Typography.Text type="tertiary">
                    {current}
                    {field.numeric.units}
                  </Typography.Text>
                )}
                {field.type === 'color' && (
                  <input
                    type="color"
                    className="cm-swatch"
                    value={/^#[\da-f]{6}$/i.test(current) ? current : '#000000'}
                    onChange={e => set(key, e.target.value)}
                  />
                )}
                <Button
                  htmlType="button"
                  theme="light"
                  type="tertiary"
                  onClick={() => change({ item, saved: rename(saved, key) })}
                >
                  {t('advancedDefault')}
                </Button>
              </div>
            )}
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
  const count = Object.values(item).reduce(
    (n, field) =>
      n + (field.type === 'dropdown' ? Object.keys(field.option).length : 0),
    0,
  );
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
      <AdvancedValues advanced={{ item, saved }} change={change} />
      <Collapse
        defaultActiveKey={
          location.hash === '#definitions' ? ['definitions'] : []
        }
      >
        <Collapse.Panel header={t('advancedSectionCode')} itemKey="definitions">
          <div className="stack" style={{ gap: 4 }}>
            {Object.entries(item).map(([key, field]) => {
              const put = (next: AdvancedItem, selection = saved) =>
                change({ item: { ...item, [key]: next }, saved: selection });
              return (
                <div className="advanced-block" key={key}>
                  <Typography.Title heading={6}>
                    {field.type} · {`/*[[${key}]]*/`}
                  </Typography.Title>
                  <div className="advanced-row">
                    <KeyInput
                      name={key}
                      values={item}
                      update={name =>
                        change({
                          item: rename(item, key, name),
                          saved: rename(saved, key, name),
                        })
                      }
                    />
                    <div className="field">
                      <span className="field-label">
                        {t('advancedDisplayName')}
                      </span>
                      <div className="field-control">
                        <Input
                          aria-label={t('advancedDisplayName')}
                          required
                          value={field.title}
                          onChange={title => put({ ...field, title })}
                        />
                      </div>
                    </div>
                    {'default' in field && (
                      <div className="field">
                        <span className="field-label">
                          {t('advancedDefault')}
                        </span>
                        <div className="field-control">
                          <Input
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
                        </div>
                      </div>
                    )}
                    <div className="tools">
                      <Button
                        htmlType="button"
                        theme="light"
                        type="danger"
                        onClick={() =>
                          change({
                            item: rename(item, key),
                            saved: rename(saved, key),
                          })
                        }
                      >
                        {t('advancedDelete')}
                      </Button>
                    </div>
                  </div>
                  {'option' in field && (
                    <>
                      {Object.entries(field.option).map(([name, o]) => {
                        const replace = (value: typeof o) =>
                          put({
                            ...field,
                            option: { ...field.option, [name]: value },
                          });
                        return (
                          <div className="advanced-row" key={name}>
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
                            <div className="field">
                              <span className="field-label">
                                {t('advancedDisplayName')}
                              </span>
                              <div className="field-control">
                                <Input
                                  aria-label={t('advancedDisplayName')}
                                  required
                                  value={o.title}
                                  onChange={title => replace({ ...o, title })}
                                />
                              </div>
                            </div>
                            {field.type === 'dropdown' && count <= limit ? (
                              <CodeMirror
                                width="min(420px,65vw)"
                                maxHeight="220px"
                                extensions={extensions}
                                theme={theme}
                                value={o.value}
                                onChange={value => replace({ ...o, value })}
                              />
                            ) : (
                              <div className="field">
                                <span className="field-label">
                                  {t('sectionCode')}
                                </span>
                                <div className="field-control">
                                  <TextArea
                                    aria-label={t('sectionCode')}
                                    value={o.value}
                                    onChange={value => replace({ ...o, value })}
                                  />
                                </div>
                              </div>
                            )}
                            <div className="tools">
                              <Button
                                htmlType="button"
                                theme="light"
                                type="danger"
                                disabled={
                                  Object.keys(field.option).length === 1
                                }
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
                      <div className="tools">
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
                    </>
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
        </Collapse.Panel>
      </Collapse>
    </div>
  );
}
