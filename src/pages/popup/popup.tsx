import {
  IconDelete,
  IconEdit,
  IconPlus,
  IconSearch,
  IconSetting,
} from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Dropdown from '@douyinfe/semi-ui/lib/es/dropdown';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Table from '@douyinfe/semi-ui/lib/es/table';
import { useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import IconBrush from '@/share/components/icon-brush';
import SemiLocale, { report } from '@/share/components/semi-locale';
import { applicableCss, canStyle } from '@/share/core/styles';
import type { SavedStyle } from '@/share/core/types';
import { request, type Snapshot, t } from '@/share/pages/api';
import { domainChoices } from './domains';

function open(query: string) {
  void browser.tabs
    .create({ url: browser.runtime.getURL('options.html') + query })
    .catch(report);
}

function CurrentTab({ styles, settings }: Snapshot) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState('');
  const compact = settings['compact-popup'];
  useEffect(() => {
    void browser.tabs
      .query({ active: true, currentWindow: true })
      .then(async ([tab]) => {
        setUrl(tab?.url || '');
        if (tab?.id == null || !canStyle(tab.url)) return;
        const status = (await browser.tabs
          .sendMessage(tab.id, 'status', { frameId: 0 })
          .catch(() => null)) as {
          error?: string;
        } | null;
        setError(status ? status.error || '' : t('xStyleUnavailableForURL'));
      })
      .catch(report);
  }, [styles]);
  const domain = canStyle(url) ? new URL(url).hostname : '';
  const query = encodeURIComponent(domain);
  const choices = domainChoices(domain);
  const list = canStyle(url) ? styles.filter(s => applicableCss(s, url)) : [];
  return (
    <main
      className="stack"
      style={{ width: 360, padding: compact ? 8 : 16, gap: compact ? 6 : 16 }}
    >
      <header>
        <Button
          icon={<IconBrush />}
          theme="solid"
          onClick={() => browser.runtime.openOptionsPage()}
        >
          xStyle
        </Button>
        <div className="tools">
          {domain && (
            <Dropdown
              trigger="click"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item
                    onClick={() =>
                      browser.tabs.create({
                        url: `https://userstyles.org/styles/browse/all/${query}`,
                      })
                    }
                  >
                    userstyles.org
                  </Dropdown.Item>
                  <Dropdown.Item
                    onClick={() =>
                      browser.tabs.create({
                        url: `https://freestyler.ws/search?q=${query}`,
                      })
                    }
                  >
                    freestyler.ws
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button aria-label={t('search')} icon={<IconSearch />} />
            </Dropdown>
          )}
          {choices.length > 1 ? (
            <Dropdown
              trigger="click"
              render={
                <Dropdown.Menu>
                  {choices.map(host => (
                    <Dropdown.Item
                      key={host}
                      onClick={() =>
                        open(`?action=add&domain=${encodeURIComponent(host)}`)
                      }
                    >
                      {host}
                    </Dropdown.Item>
                  ))}
                </Dropdown.Menu>
              }
            >
              <Button
                aria-label={t('addStyleTitle')}
                title={t('addStyleTitle')}
                icon={<IconPlus />}
              />
            </Dropdown>
          ) : (
            <Button
              aria-label={t('addStyleTitle')}
              title={t('addStyleTitle')}
              icon={<IconPlus />}
              onClick={() => open(`?action=add&domain=${query}`)}
            />
          )}
          <Button
            aria-label={t('openManage')}
            title={t('openManage')}
            icon={<IconSetting />}
            onClick={() => browser.runtime.openOptionsPage()}
          />
        </div>
      </header>
      {domain && <h2>{domain}</h2>}
      {error && <div role="alert">{error}</div>}
      {url === undefined ? (
        <progress />
      ) : !canStyle(url) ? (
        t('xStyleUnavailableForURL')
      ) : (
        <Table<SavedStyle>
          size={compact ? 'small' : 'middle'}
          showHeader={false}
          rowKey="id"
          pagination={false}
          dataSource={list}
          empty={t('popupHaveNoStyle')}
          columns={[
            {
              width: 58,
              render: (_, s) => (
                <Switch
                  aria-label={s.name}
                  checked={s.enabled}
                  onChange={enabled =>
                    request({ action: 'toggle', id: s.id, enabled }).catch(
                      report,
                    )
                  }
                />
              ),
            },
            {
              dataIndex: 'name',
              render: (_, s) => (
                <div style={{ overflowWrap: 'anywhere' }}>
                  {s.name}
                  {!compact && s.author && (
                    <div>
                      <small>{s.author}</small>
                    </div>
                  )}
                </div>
              ),
            },
            {
              width: compact ? 54 : 104,
              render: (_, s) => (
                <div className="tools">
                  <Button
                    aria-label={`${t('editStyleLabel')} ${s.name}`}
                    icon={<IconEdit />}
                    onClick={() => open(`?action=edit&id=${s.id}`)}
                  />
                  {!compact && (
                    <Button
                      type="danger"
                      aria-label={`${t('deleteStyleLabel')} ${s.name}`}
                      icon={<IconDelete />}
                      onClick={() => {
                        if (confirm(`${s.name}\n${t('deleteStyleConfirm')}`))
                          void request({ action: 'remove', id: s.id }).catch(
                            report,
                          );
                      }}
                    />
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
      <div className="row">
        {t('disableAllStyles')}
        <Switch
          aria-label={t('disableAllStyles')}
          checked={settings.disableAll}
          onChange={disableAll =>
            request({ action: 'settings', patch: { disableAll } }).catch(report)
          }
        />
      </div>
    </main>
  );
}

export default function Popup() {
  return <SemiLocale>{data => <CurrentTab {...data} />}</SemiLocale>;
}
