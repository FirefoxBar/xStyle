import { IconEdit, IconPlay, IconStop } from '@douyinfe/semi-icons';
import { Button, Checkbox, Select, Space, Typography } from '@douyinfe/semi-ui';
import { useEffect, useRef, useState } from 'react';
import browser, { type Runtime, type Tabs } from 'webextension-polyfill';
import { canStyle } from '@/share/core/styles';
import type { BasicStyle } from '@/share/core/types';
import { request, t } from '@/share/pages/api';

export default function Preview({
  draft,
  id,
  insert,
}: {
  draft: BasicStyle;
  id?: number;
  insert: (selector: string, url?: URL) => void;
}) {
  const [tabs, setTabs] = useState<Tabs.Tab[]>([]);
  const [target, setTarget] = useState('');
  const [port, setPort] = useState<Runtime.Port>();
  const [status, setStatus] = useState('');
  const [limit, setLimit] = useState(true);
  const [picking, setPicking] = useState(false);
  const picker = useRef<Runtime.Port>();
  useEffect(() => () => picker.current?.disconnect(), []);
  async function pick() {
    const home = await browser.tabs.getCurrent();
    const tab = tabs.find(tab => String(tab.id) === target);
    if (!home?.id || !tab?.id) return;
    const connection = browser.tabs.connect(tab.id, {
      name: 'pick',
      frameId: 0,
    });
    picker.current = connection;
    setPicking(true);
    setStatus('');
    connection.onDisconnect.addListener(() => {
      if (picker.current !== connection) return;
      setPicking(false);
      setStatus(t('xStyleUnavailableForURL'));
    });
    connection.onMessage.addListener(data => {
      picker.current = undefined;
      connection.disconnect();
      setPicking(false);
      const result = data as { selector: string; url: string } | null;
      if (result)
        insert(result.selector, limit ? new URL(result.url) : undefined);
      void activate(home).catch(error => setStatus(String(error)));
    });
    await activate(tab);
  }
  async function activate(tab: Tabs.Tab) {
    await browser.tabs.update(tab.id!, { active: true });
    if (tab.windowId != null)
      await browser.windows.update(tab.windowId, { focused: true });
  }
  useEffect(() => {
    async function list() {
      const pages = (await browser.tabs.query({})).filter(
        tab => tab.id != null && canStyle(tab.url),
      );
      setTabs(pages);
      setTarget(current =>
        pages.some(tab => String(tab.id) === current)
          ? current
          : String(pages[0]?.id ?? ''),
      );
    }
    void list();
    window.addEventListener('focus', list);
    return () => window.removeEventListener('focus', list);
  }, []);
  useEffect(() => {
    if (!port) return;
    port.onDisconnect.addListener(() => {
      setStatus(t('xStyleUnavailableForURL'));
      setPort(undefined);
    });
    port.onMessage.addListener(data => {
      const { error, matched } = data as { error?: string; matched: boolean };
      setStatus(error || (matched ? '' : t('previewInactive')));
    });
    return () => port.disconnect();
  }, [port]);
  useEffect(() => {
    if (!port) return;
    let stale = false;
    const timer = setTimeout(() => {
      request({ action: 'preview', style: draft })
        .then(sections => {
          if (!stale) port.postMessage({ id: id ?? 0, sections });
        })
        .catch(error => {
          if (!stale) setStatus(String(error));
        });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [port, draft, id]);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Select
        aria-label={t('targetTab')}
        style={{ width: '100%' }}
        value={target}
        disabled={!!port || picking}
        onChange={value => setTarget(String(value))}
        optionList={tabs.map(tab => ({
          value: String(tab.id),
          label: `${tab.title} · ${tab.url}`,
        }))}
      />
      <Space wrap spacing={8}>
        <Button
          htmlType="button"
          theme="light"
          type="tertiary"
          icon={port ? <IconStop /> : <IconPlay />}
          disabled={!target && !port}
          onClick={() => {
            setStatus('');
            setPort(
              port
                ? undefined
                : browser.tabs.connect(Number(target), {
                    name: 'preview',
                    frameId: 0,
                  }),
            );
          }}
        >
          {t(port ? 'stopPreview' : 'livePreview')}
        </Button>
        <Button
          htmlType="button"
          theme="light"
          type="tertiary"
          icon={<IconEdit />}
          disabled={!target && !picking}
          onClick={() => {
            if (picking) {
              picker.current?.disconnect();
              setPicking(false);
            } else
              void pick().catch(error => {
                picker.current?.disconnect();
                setPicking(false);
                setStatus(String(error));
              });
          }}
        >
          {t(picking ? 'confirmStop' : 'pickElement')}
        </Button>
      </Space>
      <Checkbox
        checked={limit}
        disabled={picking}
        onChange={e => setLimit(!!e.target.checked)}
      >
        {t('limitSite')}
      </Checkbox>
      {status && (
        <Typography.Text type="warning" role="status">
          {status}
        </Typography.Text>
      )}
    </div>
  );
}
