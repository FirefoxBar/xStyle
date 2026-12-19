import type { Extension } from '@codemirror/state';
import Button from '@douyinfe/semi-ui/lib/es/button';
import CodeMirror from '@uiw/react-codemirror';
import { report } from '@/share/components/semi-locale';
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
  return (
    <label>
      {t('advancedName')}{' '}
      <input
        required
        pattern="[a-zA-Z0-9_\-]+"
        defaultValue={name}
        onInput={({ currentTarget: input }) =>
          input.setCustomValidity(
            input.value !== name && Object.hasOwn(values, input.value)
              ? `${t('advancedName')}：${input.value}`
              : '',
          )
        }
        onBlur={({ target }) => {
          if (target.value !== name && target.reportValidity())
            update(target.value);
        }}
      />
    </label>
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
  return (
    <>
      {Object.keys(item).length > 0 && (
        <fieldset className="tools" id="advanced">
          <legend>{t('advancedTitle')}</legend>
          {Object.entries(item).map(([key, field]) => {
            const current = Object.hasOwn(saved, key)
              ? saved[key]!
              : 'default' in field
                ? field.default
                : (field.choice ?? Object.keys(field.option)[0] ?? '');
            return (
              <div className="tools" key={key}>
                {'option' in field ? (
                  <>
                    <label>
                      {field.title}{' '}
                      <select
                        value={
                          Object.hasOwn(field.option, current) ? current : ''
                        }
                        onChange={e => set(key, e.target.value)}
                      >
                        {Object.entries(field.option).map(([name, o]) => (
                          <option value={name} key={name}>
                            {o.title}
                          </option>
                        ))}
                        {field.type === 'image' && (
                          <option value="">{t('advancedEnterURL')}</option>
                        )}
                      </select>
                    </label>
                    {field.type === 'image' && (
                      <>
                        {!Object.hasOwn(field.option, current) && (
                          <input
                            aria-label={t('advancedEnterURL')}
                            required
                            value={current}
                            onChange={e => set(key, e.target.value)}
                          />
                        )}
                        <label>
                          {t('advancedSelectFile')}{' '}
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
                  <label>
                    {field.title}{' '}
                    <input
                      type={field.numeric?.type ?? 'text'}
                      min={field.numeric?.min ?? undefined}
                      max={field.numeric?.max ?? undefined}
                      step={field.numeric?.step ?? undefined}
                      value={current}
                      onChange={e => set(key, e.target.value)}
                    />
                    {field.numeric && (
                      <output>
                        {current}
                        {field.numeric.units}
                      </output>
                    )}
                    {field.type === 'color' && (
                      <input
                        type="color"
                        value={
                          /^#[\da-f]{6}$/i.test(current) ? current : '#000000'
                        }
                        onChange={e => set(key, e.target.value)}
                      />
                    )}
                  </label>
                )}
                <Button
                  htmlType="button"
                  aria-label={t('advancedDefault')}
                  onClick={() => change({ item, saved: rename(saved, key) })}
                >
                  {t('advancedDefault')}
                </Button>
              </div>
            );
          })}
        </fieldset>
      )}
    </>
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
    <>
      <AdvancedValues advanced={{ item, saved }} change={change} />
      <details open={location.hash === '#definitions'}>
        <summary>{t('advancedSectionCode')}</summary>
        {Object.entries(item).map(([key, field]) => {
          const put = (next: AdvancedItem, selection = saved) =>
            change({ item: { ...item, [key]: next }, saved: selection });
          return (
            <fieldset key={key} className="stack">
              <legend>
                {field.type} · {`/*[[${key}]]*/`}
              </legend>
              <div className="tools">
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
                <label>
                  {t('advancedDisplayName')}{' '}
                  <input
                    required
                    value={field.title}
                    onChange={e => put({ ...field, title: e.target.value })}
                  />
                </label>
                {'default' in field && (
                  <label>
                    {t('advancedDefault')}{' '}
                    <input
                      required={field.type === 'color'}
                      value={field.default}
                      onChange={e =>
                        put(
                          { ...field, default: e.target.value },
                          saved[key] === field.default
                            ? rename(saved, key)
                            : saved,
                        )
                      }
                    />
                  </label>
                )}
                <Button
                  htmlType="button"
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
              {'option' in field && (
                <>
                  {Object.entries(field.option).map(([name, o]) => {
                    const replace = (value: typeof o) =>
                      put({
                        ...field,
                        option: { ...field.option, [name]: value },
                      });
                    return (
                      <div className="tools" key={name}>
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
                        <label>
                          {t('advancedDisplayName')}{' '}
                          <input
                            required
                            value={o.title}
                            onChange={e =>
                              replace({ ...o, title: e.target.value })
                            }
                          />
                        </label>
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
                          <label>
                            {t('sectionCode')}{' '}
                            <textarea
                              value={o.value}
                              onChange={e =>
                                replace({ ...o, value: e.target.value })
                              }
                            />
                          </label>
                        )}
                        <Button
                          htmlType="button"
                          disabled={Object.keys(field.option).length === 1}
                          onClick={() =>
                            put(
                              { ...field, option: rename(field.option, name) },
                              saved[key] === name ? rename(saved, key) : saved,
                            )
                          }
                        >
                          {t('advancedDelete')}
                        </Button>
                      </div>
                    );
                  })}
                  <Button
                    htmlType="button"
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
                </>
              )}
            </fieldset>
          );
        })}
        <div className="tools">
          {(['text', 'color', 'dropdown', 'image'] as const).map(type => (
            <Button key={type} htmlType="button" onClick={() => add(type)}>
              {t(`advancedAdd${type[0]!.toUpperCase() + type.slice(1)}`)}
            </Button>
          ))}
        </div>
      </details>
    </>
  );
}
