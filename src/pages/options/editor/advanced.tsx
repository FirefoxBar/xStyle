import type { Extension } from '@codemirror/state';
import { IconDelete } from '@douyinfe/semi-icons';
import {
  ArrayField,
  Button,
  Form,
  Input,
  Select,
  Tag,
  Typography,
  useFormState,
  withField,
} from '@douyinfe/semi-ui';
import CodeMirror from '@uiw/react-codemirror';
import { ColorSwatch } from '@/share/components/color-swatch';
import { report } from '@/share/components/semi-locale';
import type { BasicStyle } from '@/share/core/types';
import { t } from '@/share/pages/api';
import {
  type AdvancedFormItem,
  advancedKeyPattern,
  createFormItem,
  createFormOption,
  type EditorFormValues,
  nextAdvancedKey,
} from './form';

type Advanced = BasicStyle['advanced'];
type ValidateStatus = 'default' | 'error' | 'warning' | 'success';

const typeTags = {
  text: { label: 'advancedTypeText', color: 'blue' },
  color: { label: 'advancedTypeColor', color: 'orange' },
  dropdown: { label: 'advancedTypeDropdown', color: 'purple' },
  image: { label: 'advancedTypeImage', color: 'green' },
} as const;

function formItems(values: unknown): AdvancedFormItem[] {
  const advanced = (values as Partial<EditorFormValues> | undefined)?.advanced;
  return Array.isArray(advanced?.items) ? advanced.items : [];
}

function validateText(value: unknown) {
  return String(value ?? '').trim() ? '' : t('validationRequired');
}

function validateItemName(value: unknown, allValues: unknown) {
  const name = String(value ?? '').trim();
  if (!name) return t('validationRequired');
  if (!advancedKeyPattern.test(name)) return t('advancedNameInvalid');
  const items = formItems(allValues);
  return items.filter(item => String(item.name ?? '').trim() === name).length >
    1
    ? t('advancedNameDuplicate')
    : '';
}

function validateOptionName(
  value: unknown,
  allValues: unknown,
  itemIndex: number,
) {
  const name = String(value ?? '').trim();
  if (!name) return t('validationRequired');
  if (!advancedKeyPattern.test(name)) return t('advancedNameInvalid');
  const options = formItems(allValues)[itemIndex]?.option ?? [];
  return options.filter(option => String(option.name ?? '').trim() === name)
    .length > 1
    ? t('advancedNameDuplicate')
    : '';
}

function DefaultInput({
  value,
  onChange,
  onBlur,
  color = false,
  label,
  validateStatus,
}: {
  value?: string | null;
  onChange?: (value: string) => void;
  onBlur?: (event: { target: EventTarget }) => void;
  color?: boolean;
  label: string;
  required?: boolean;
  validateStatus?: ValidateStatus;
}) {
  const text = value ?? '';
  return (
    <div className="adv-default">
      <Input
        aria-label={label}
        prefix={t('advancedDefault')}
        value={text}
        validateStatus={validateStatus}
        onChange={next => onChange?.(next)}
        onBlur={event => onBlur?.(event as unknown as { target: EventTarget })}
      />
      {color && (
        <ColorSwatch
          value={text}
          label={t('advancedDefault')}
          onChange={next => onChange?.(next)}
        />
      )}
    </div>
  );
}

const DefaultField = withField(DefaultInput);

function CodeInput({
  value,
  onChange,
  extensions,
  theme,
}: {
  value?: string | null;
  onChange?: (value: string) => void;
  extensions: Extension[];
  theme: 'dark' | 'light' | Extension;
}) {
  return (
    <CodeMirror
      width="100%"
      maxHeight="160px"
      extensions={extensions}
      theme={theme}
      value={value ?? ''}
      onChange={next => onChange?.(next)}
    />
  );
}

const CodeEditorField = withField(CodeInput);

interface OptionsProps {
  limit: number;
  extensions: Extension[];
  theme: 'dark' | 'light' | Extension;
}

interface ValuesProps {
  advanced: Advanced;
  change: (advanced: Advanced) => void;
  id?: string;
}

export function AdvancedValues({
  advanced: { item, saved },
  change,
  id,
}: ValuesProps) {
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
                onClick={() => change({ item, saved: renameKey(saved, key) })}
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

function renameKey<T>(values: Record<string, T>, key: string) {
  return Object.fromEntries(
    Object.entries(values).filter(([name]) => name !== key),
  );
}

function AdvancedOptionRow({
  itemIndex,
  optionIndex,
  optionField,
  useCode,
  isImage,
  onRemove,
  extensions,
  theme,
}: {
  itemIndex: number;
  optionIndex: number;
  optionField: string;
  useCode: boolean;
  isImage: boolean;
  onRemove: () => void;
  extensions: Extension[];
  theme: 'dark' | 'light' | Extension;
}) {
  const { values } = useFormState();
  const item = formItems(values)[itemIndex];
  const option = item?.option?.[optionIndex];
  if (!option) return null;
  const optionCount = item?.option?.length ?? 0;
  return (
    <div className="adv-row">
      <Form.Input
        label={t('advancedName')}
        placeholder={t('advancedName')}
        required
        allowEmptyString
        field={`${optionField}.name`}
        trigger="blur"
        validator={(value, allValues) =>
          validateOptionName(value, allValues, itemIndex)
        }
      />
      <Form.Input
        label={t('advancedDisplayName')}
        placeholder={t('advancedDisplayName')}
        required
        allowEmptyString
        field={`${optionField}.title`}
        trigger="blur"
        validator={validateText}
      />
      {useCode ? (
        <CodeEditorField
          label={t('sectionCode')}
          allowEmptyString
          field={`${optionField}.value`}
          fieldClassName="adv-field-code"
          extensions={extensions}
          theme={theme}
        />
      ) : isImage ? (
        <Form.Input
          label={t('advancedEnterURL')}
          placeholder={t('advancedEnterURL')}
          allowEmptyString
          field={`${optionField}.value`}
        />
      ) : (
        <Form.TextArea
          label={t('sectionCode')}
          allowEmptyString
          field={`${optionField}.value`}
        />
      )}
      <div className="adv-actions">
        <Button
          htmlType="button"
          theme="light"
          type="danger"
          disabled={optionCount <= 1}
          onClick={onRemove}
        >
          {t('advancedDelete')}
        </Button>
      </div>
    </div>
  );
}

function AdvancedItemRow({
  index,
  itemField,
  onRemove,
  limit,
  extensions,
  theme,
}: {
  index: number;
  itemField: string;
  onRemove: () => void;
  limit: number;
  extensions: Extension[];
  theme: 'dark' | 'light' | Extension;
}) {
  const { values } = useFormState();
  const items = formItems(values);
  const item = items[index];
  if (!item) return null;
  const hasDefault = item.type === 'text' || item.type === 'color';
  const tag = typeTags[item.type];
  return (
    <div className="advanced-block">
      <div className="adv-item-row">
        <Tag className="adv-type" color={tag.color} size="small">
          {t(tag.label)}
        </Tag>
        <div className="adv-key">
          <span className="adv-comment">{'/*[['}</span>
          <Form.Input
            noLabel
            allowEmptyString
            aria-label={t('advancedName')}
            placeholder={t('advancedName')}
            field={`${itemField}.name`}
            fieldClassName="adv-name-field"
            trigger="blur"
            validator={validateItemName}
          />
          <span className="adv-comment">{']]*/'}</span>
        </div>
        <Form.Input
          noLabel
          allowEmptyString
          prefix={t('advancedDisplayName')}
          aria-label={t('advancedDisplayName')}
          required
          field={`${itemField}.title`}
          fieldClassName="adv-title-field"
          trigger="blur"
          validator={validateText}
        />
        {hasDefault ? (
          <DefaultField
            noLabel
            color={item.type === 'color'}
            label={t('advancedDefault')}
            field={`${itemField}.default`}
            fieldClassName="adv-default-field"
            allowEmptyString
            required={item.type === 'color'}
            trigger="blur"
            validator={item.type === 'color' ? validateText : undefined}
          />
        ) : (
          <div className="adv-default adv-default-empty" />
        )}
        <Button
          htmlType="button"
          theme="light"
          type="danger"
          icon={<IconDelete />}
          aria-label={t('advancedDelete')}
          onClick={onRemove}
        />
      </div>
      {item.option && (
        <ArrayField field={`${itemField}.option`}>
          {({ addWithInitValue, arrayFields }) => (
            <div className="adv-options">
              {arrayFields.map(
                ({ key, field: optionField, remove }, optionIndex) => (
                  <AdvancedOptionRow
                    key={`${key}:${optionField}`}
                    itemIndex={index}
                    optionIndex={optionIndex}
                    optionField={optionField}
                    useCode={item.type === 'dropdown' && items.length <= limit}
                    isImage={item.type === 'image'}
                    onRemove={remove}
                    extensions={extensions}
                    theme={theme}
                  />
                ),
              )}
              <div className="adv-add-row">
                <Button
                  htmlType="button"
                  theme="light"
                  type="tertiary"
                  onClick={() =>
                    addWithInitValue(
                      createFormOption(nextAdvancedKey(item.option ?? [])),
                    )
                  }
                >
                  {t('advancedAdd')}
                </Button>
              </div>
            </div>
          )}
        </ArrayField>
      )}
    </div>
  );
}

export default function AdvancedOptions({
  limit,
  extensions,
  theme,
}: OptionsProps) {
  const { values } = useFormState();
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="advanced-defs">
        <ArrayField field="advanced.items">
          {({ addWithInitValue, arrayFields }) => (
            <>
              {arrayFields.map(({ key, field: itemField, remove }, index) => (
                <AdvancedItemRow
                  key={`${key}:${itemField}`}
                  index={index}
                  itemField={itemField}
                  onRemove={remove}
                  limit={limit}
                  extensions={extensions}
                  theme={theme}
                />
              ))}
              <div className="tools">
                {(['text', 'color', 'dropdown', 'image'] as const).map(type => (
                  <Button
                    key={type}
                    htmlType="button"
                    theme="light"
                    type="tertiary"
                    onClick={() =>
                      addWithInitValue(
                        createFormItem(
                          type,
                          nextAdvancedKey(formItems(values)),
                        ),
                      )
                    }
                  >
                    {t(`advancedAdd${type[0]!.toUpperCase() + type.slice(1)}`)}
                  </Button>
                ))}
              </div>
            </>
          )}
        </ArrayField>
      </div>
    </div>
  );
}
