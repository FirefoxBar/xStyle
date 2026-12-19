import { css } from '@emotion/css';
import { useEffect, useState } from 'react';
import { withErrorBoundary } from '@/share/components/error-boundary';
import { report } from '@/share/components/semi-locale';
import {
  Button,
  Card,
  Input,
  List,
  Select,
  Switch,
  Typography,
} from '@/share/components/ui';
import type { Settings } from '@/share/core/types';
import { request, t } from '@/share/pages/api';
import { palettes } from '../../editor/palettes';
import ShortcutTable from '../../editor/shortcut-table';
import { shortcuts } from '../../editor/shortcuts';

const cardStyle = css`
  .semi-card-body {
    padding: 0;
  }
  .list-item {
    .title {
      display: block;
      font-weight: bold;
    }
    .content {
      font-size: 12px;
    }
  }
  @media screen and (max-width: 600px) {
    .semi-list-item {
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
    .semi-list-item-extra {
      margin-left: 0;
    }
  }
`;

function NumberSetting({
  value,
  min,
  max,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <Input
      type="number"
      min={min}
      max={max}
      value={text}
      style={{ width: 140 }}
      onChange={setText}
      onBlur={() => {
        const next = Number(text);
        if (Number.isFinite(next) && next >= min && next <= max) onCommit(next);
        else setText(String(value));
      }}
    />
  );
}

function PrefItem({
  title,
  help,
  extra,
}: {
  title: string;
  help?: string;
  extra: React.ReactNode;
}) {
  return (
    <List.Item
      main={
        <div className="list-item">
          <Typography.Text className="title">{title}</Typography.Text>
          {help && (
            <Typography.Text type="quaternary" className="content">
              {help}
            </Typography.Text>
          )}
        </div>
      }
      extra={extra}
    />
  );
}

function OptionsSection({
  settings,
  visible,
}: {
  settings: Settings;
  visible: boolean;
}) {
  const update = (patch: Partial<Settings>) =>
    request({ action: 'settings', patch }).catch(report);
  const bindings = shortcuts(settings);
  const themeOptions = [
    { value: 'default', label: t('followInterface') },
    { value: 'light', label: t('themeLight') },
    { value: 'dark', label: t('themeDark') },
    ...(['light', 'dark'] as const).flatMap(scheme =>
      palettes[scheme].map(([id, label]) => ({
        value: id,
        label: `${t(scheme === 'light' ? 'themeLight' : 'themeDark')} · ${label}`,
      })),
    ),
  ];
  const toggles: Array<[keyof Settings, string, string?]> = [
    ['disableAll', 'disableAllStyles'],
    ['show-badge', 'menuShowBadge', 'prefShowBadge'],
    ['auto-update', 'autoUpdateStyles'],
    ['only-applies-html', 'onlyAppliesToHTML'],
    ['compact-popup', 'displayCompactPopup'],
  ];
  const numbers: Array<[keyof Settings, string, number, number, string?]> = [
    ['editor.tabSize', 'cm_tabSize', 1, 16],
    ['editor.fontSize', 'fontSize', 8, 64],
    ['editor.initAdvanced', 'advancedInitMax', 0, 100, 'advancedInitMaxHelp'],
    ['editor.lintDelay', 'cm_lintDelay', 100, 10000],
    ['editor.gt.port', 'GT_port', 1, 65535],
  ];

  const customShortcuts = settings['editor.shortcuts'][bindings.profile] ?? {};
  const generalItems = [
    ...toggles.map(([key, label, help]) => ({
      key,
      title: t(label),
      help: help ? t(help) : undefined,
      extra: (
        <Switch
          aria-label={t(label)}
          checked={settings[key] as boolean}
          onChange={value => void update({ [key]: value } as Partial<Settings>)}
        />
      ),
    })),
    {
      key: 'dark-mode',
      title: t('interfaceTheme'),
      help: undefined as string | undefined,
      extra: (
        <Select
          aria-label={t('interfaceTheme')}
          value={settings['dark-mode']}
          style={{ width: 160 }}
          onChange={value => void update({ 'dark-mode': String(value) })}
          optionList={[
            { value: 'auto', label: t('followSystem') },
            { value: 'off', label: t('themeLight') },
            { value: 'on', label: t('themeDark') },
          ]}
        />
      ),
    },
  ];

  return (
    <section
      className={`section-options two-row ${visible ? 'visible' : 'in-visible'}`}
    >
      <div>
        <Card className={cardStyle} title={t('optionsHeading')}>
          <List
            dataSource={generalItems}
            renderItem={item => (
              <PrefItem
                key={item.key}
                title={item.title}
                help={item.help}
                extra={item.extra}
              />
            )}
          />
        </Card>
        <Card
          title={t('shortcuts')}
          headerExtraContent={
            <Button
              theme="light"
              type="tertiary"
              disabled={!Object.keys(customShortcuts).length}
              onClick={() =>
                void update({
                  'editor.shortcuts': {
                    ...settings['editor.shortcuts'],
                    [bindings.profile]: {},
                  },
                })
              }
            >
              {t('resetShortcuts')}
            </Button>
          }
        >
          <ShortcutTable
            key={bindings.profile}
            bindings={bindings}
            update={custom =>
              void update({
                'editor.shortcuts': {
                  ...settings['editor.shortcuts'],
                  [bindings.profile]: custom,
                },
              })
            }
          />
        </Card>
      </div>
      <div>
        <Card className={cardStyle} title={t('editorSetting')}>
          <List
            dataSource={[
              {
                key: 'editor.theme',
                title: t('cm_theme'),
                help: undefined as string | undefined,
                extra: (
                  <Select
                    aria-label={t('cm_theme')}
                    value={settings['editor.theme']}
                    style={{ width: 200 }}
                    onChange={value =>
                      void update({ 'editor.theme': String(value) })
                    }
                    optionList={themeOptions}
                  />
                ),
              },
              {
                key: 'editor.keyMap',
                title: t('cm_keyMap'),
                help: undefined as string | undefined,
                extra: (
                  <Select
                    aria-label={t('cm_keyMap')}
                    value={settings['editor.keyMap']}
                    style={{ width: 160 }}
                    onChange={value =>
                      void update({ 'editor.keyMap': String(value) })
                    }
                    optionList={['default', 'vim', 'emacs', 'sublime'].map(
                      name => ({ value: name, label: name }),
                    )}
                  />
                ),
              },
              ...[
                ['editor.lineWrapping', 'cm_lineWrapping'],
                ['editor.indentWithTabs', 'cm_indentWithTabs'],
                ['editor.smartIndent', 'cm_smartIndent'],
              ].map(([key, label]) => ({
                key,
                title: t(label),
                help: undefined as string | undefined,
                extra: (
                  <Switch
                    aria-label={t(label)}
                    checked={settings[key as keyof Settings] as boolean}
                    onChange={value =>
                      void update({ [key]: value } as Partial<Settings>)
                    }
                  />
                ),
              })),
              ...numbers.map(([key, label, min, max, help]) => ({
                key,
                title: t(label),
                help: help ? t(help) : undefined,
                extra: (
                  <NumberSetting
                    value={settings[key] as number}
                    min={min}
                    max={max}
                    onCommit={value =>
                      void update({ [key]: value } as Partial<Settings>)
                    }
                  />
                ),
              })),
            ]}
            renderItem={item => (
              <PrefItem
                key={item.key}
                title={item.title}
                help={item.help}
                extra={item.extra}
              />
            )}
          />
        </Card>
      </div>
    </section>
  );
}

export default withErrorBoundary(OptionsSection);
