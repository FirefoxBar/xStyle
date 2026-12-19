import {
  IconDelete,
  IconEdit,
  IconMenu,
  IconPlus,
  IconSearch,
  IconSetting,
} from '@douyinfe/semi-icons';
import { useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import { confirm } from '@/share/components/modal';
import SemiLocale, { report } from '@/share/components/semi-locale';
import {
  Button,
  Dropdown,
  Empty,
  Nav,
  Space,
  Spin,
  Switch,
  Tooltip,
  Typography,
} from '@/share/components/ui';
import { applicableCss, canStyle } from '@/share/core/styles';
import { request, type Snapshot, t } from '@/share/pages/api';
import { domainChoices } from './domains';
import './popup.css';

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
    <div className="popup-shell">
      <Nav
        className="navbar semi-always-dark"
        selectedKeys={['rules']}
        onSelect={({ itemKey }) => {
          if (itemKey === 'setting') {
            void browser.runtime.openOptionsPage();
            window.close();
          }
        }}
        header={{
          logo: <img src="/images/128.png" width="32" alt="" />,
          text: 'xStyle',
        }}
        items={[
          { itemKey: 'rules', text: t('styles'), icon: <IconMenu /> },
          { itemKey: 'setting', text: t('openManage'), icon: <IconSetting /> },
        ]}
        isCollapsed
        footer={
          <div>
            <Tooltip content={t('disableAllStyles')} position="right">
              <Switch
                aria-label={t('disableAllStyles')}
                checked={!settings.disableAll}
                onChange={enable =>
                  void request({
                    action: 'settings',
                    patch: { disableAll: !enable },
                  }).catch(report)
                }
                size="small"
              />
            </Tooltip>
          </div>
        }
      />
      <main className="main-content popup-main">
        <div className="popup-header">
          <Typography.Title heading={4} ellipsis={{ showTooltip: true }}>
            {domain || 'xStyle'}
          </Typography.Title>
          <Space spacing={4}>
            {domain && (
              <Dropdown
                trigger="click"
                render={
                  <Dropdown.Menu>
                    <Dropdown.Item
                      onClick={() =>
                        void browser.tabs.create({
                          url: `https://userstyles.org/styles/browse/all/${query}`,
                        })
                      }
                    >
                      userstyles.org
                    </Dropdown.Item>
                    <Dropdown.Item
                      onClick={() =>
                        void browser.tabs.create({
                          url: `https://freestyler.ws/search?q=${query}`,
                        })
                      }
                    >
                      freestyler.ws
                    </Dropdown.Item>
                  </Dropdown.Menu>
                }
              >
                <Tooltip content={t('search')}>
                  <Button
                    theme="borderless"
                    type="tertiary"
                    aria-label={t('search')}
                    icon={<IconSearch />}
                  />
                </Tooltip>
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
                <Tooltip content={t('addStyleTitle')}>
                  <Button
                    theme="borderless"
                    type="tertiary"
                    aria-label={t('addStyleTitle')}
                    icon={<IconPlus />}
                  />
                </Tooltip>
              </Dropdown>
            ) : (
              <Tooltip content={t('addStyleTitle')}>
                <Button
                  theme="borderless"
                  type="tertiary"
                  aria-label={t('addStyleTitle')}
                  icon={<IconPlus />}
                  onClick={() => open(`?action=add&domain=${query}`)}
                />
              </Tooltip>
            )}
          </Space>
        </div>
        {error && (
          <div className="popup-notice" role="alert">
            {error}
          </div>
        )}
        {url === undefined ? (
          <div className="loading-screen">
            <Spin />
          </div>
        ) : !canStyle(url) ? (
          <Empty description={t('xStyleUnavailableForURL')} />
        ) : list.length === 0 ? (
          <Empty description={t('popupHaveNoStyle')} />
        ) : (
          <div className="popup-body">
            {list.map(s => (
              <div className="popup-row" key={s.id}>
                <Switch
                  size="small"
                  aria-label={s.name}
                  checked={s.enabled}
                  onChange={enabled =>
                    void request({
                      action: 'toggle',
                      id: s.id,
                      enabled,
                    }).catch(report)
                  }
                />
                <div className="popup-name">
                  <span>{s.name}</span>
                  {!compact && s.author && <small>{s.author}</small>}
                </div>
                <Space spacing={2}>
                  <Tooltip content={t('editStyleLabel')}>
                    <Button
                      theme="borderless"
                      type="tertiary"
                      size="small"
                      aria-label={`${t('editStyleLabel')} ${s.name}`}
                      icon={<IconEdit />}
                      onClick={() => open(`?action=edit&id=${s.id}`)}
                    />
                  </Tooltip>
                  {!compact && (
                    <Tooltip content={t('deleteStyleLabel')}>
                      <Button
                        theme="borderless"
                        type="danger"
                        size="small"
                        aria-label={`${t('deleteStyleLabel')} ${s.name}`}
                        icon={<IconDelete />}
                        onClick={() => {
                          confirm({
                            title: t('deleteStyleLabel'),
                            content: `${s.name} · ${t('deleteStyleConfirm')}`,
                            okButtonProps: { type: 'danger' },
                            onOk: () =>
                              request({ action: 'remove', id: s.id }).catch(
                                report,
                              ),
                          });
                        }}
                      />
                    </Tooltip>
                  )}
                </Space>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default function Popup() {
  return <SemiLocale>{data => <CurrentTab {...data} />}</SemiLocale>;
}
