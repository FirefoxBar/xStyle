import Button from '@douyinfe/semi-ui/lib/es/button';
import { css } from '@emotion/css';
import { useState } from 'react';
import type { Settings } from '@/share/core/types';
import { t } from '@/share/pages/api';
import {
  rebind,
  type Shortcut,
  type Shortcuts,
  shortcutKey,
} from './shortcuts';

const table = css`
  width: 100%;
  text-align: start;
  border-collapse: collapse;
  th,
  td {
    padding: 8px 4px;
    border-bottom: 1px solid var(--semi-color-border);
    text-align: start;
  }
  tbody th {
    font-weight: normal;
  }
  kbd {
    display: inline-block;
    padding: 2px 6px;
    margin: 2px;
    font: inherit;
    background: var(--semi-color-fill-0);
    border: 1px solid var(--semi-color-border);
    border-radius: 4px;
  }
`;

export default function ShortcutTable({
  bindings,
  update,
}: {
  bindings: Shortcuts;
  update?: (custom: Settings['editor.shortcuts'][string]) => void;
}) {
  const { rows, custom } = bindings;
  const [recording, setRecording] = useState<string>();
  const [warning, setWarning] = useState<{ id: string; message: string }>();
  function change(row: Shortcut, key?: string) {
    const result = rebind(bindings, row, key);
    if (result.conflict) {
      setWarning({
        id: row.id,
        message: `${t('shortcutConflict')}: ${t(result.conflict)}`,
      });
      return;
    }
    setRecording(undefined);
    setWarning(undefined);
    update?.(result.next);
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      {update && (
        <div className="row">
          <h3>{t('shortcuts')}</h3>
          <Button
            htmlType="button"
            disabled={!Object.keys(custom).length}
            onClick={() => {
              setWarning(undefined);
              update({});
            }}
          >
            {t('resetShortcuts')}
          </Button>
        </div>
      )}
      <table className={table} aria-label={t('shortcuts')}>
        <thead>
          <tr>
            <th scope="col">{t('shortcutCommand')}</th>
            <th scope="col">{t('shortcuts')}</th>
            {update && <th scope="col">{t('cloudFileAction')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            if (!update && !row.keys.length) return null;
            const active = recording === row.id;
            const action = active ? t('helpKeyMapHotkey') : t('changeShortcut');
            return (
              <tr key={row.id}>
                <th scope="row">{t(row.id)}</th>
                <td>
                  {row.keys.length
                    ? row.keys.map(key => <kbd key={key}>{key}</kbd>)
                    : t('unassigned')}
                </td>
                {update && (
                  <td>
                    <div className="tools">
                      <Button
                        htmlType="button"
                        aria-label={`${action} · ${t(row.id)}`}
                        theme={active ? 'solid' : 'light'}
                        onClick={e => {
                          e.currentTarget.focus();
                          setRecording(active ? undefined : row.id);
                          setWarning(undefined);
                        }}
                        onBlur={() => {
                          setRecording(undefined);
                          setWarning(undefined);
                        }}
                        onKeyDown={e => {
                          if (
                            !active ||
                            e.key === 'Tab' ||
                            e.nativeEvent.isComposing
                          )
                            return;
                          e.preventDefault();
                          if (e.key === 'Escape') {
                            setRecording(undefined);
                            setWarning(undefined);
                            return;
                          }
                          if (
                            e.repeat ||
                            ['Control', 'Alt', 'Meta', 'Shift'].includes(e.key)
                          )
                            return;
                          const key = shortcutKey(e.nativeEvent);
                          if (!key)
                            return setWarning({
                              id: row.id,
                              message: t('shortcutInvalid'),
                            });
                          change(row, key);
                        }}
                      >
                        {action}
                      </Button>
                      <Button
                        htmlType="button"
                        disabled={!custom[row.id]}
                        aria-label={`${t('resetShortcut')} · ${t(row.id)}`}
                        onClick={() => change(row)}
                      >
                        {t('resetShortcut')}
                      </Button>
                    </div>
                    <div
                      role="status"
                      style={{ color: 'var(--semi-color-danger)' }}
                    >
                      {warning?.id === row.id && warning.message}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
