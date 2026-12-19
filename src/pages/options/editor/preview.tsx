import { useEffect, useState } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import browser, { type Runtime, type Tabs } from 'webextension-polyfill';
import { canStyle } from '@/share/core/styles';
import type { BasicStyle } from '@/share/core/types';
import { request, t } from '@/share/pages/api';

export default function Preview({ draft, id }: { draft: BasicStyle; id?: number }) {
  const [tabs, setTabs] = useState<Tabs.Tab[]>([]);
  const [target, setTarget] = useState('');
  const [port, setPort] = useState<Runtime.Port>();
  const [status, setStatus] = useState('');
  useEffect(() => {
    async function list() {
      const pages = (await browser.tabs.query({})).filter((tab) => tab.id != null && canStyle(tab.url));
      setTabs(pages);
      setTarget((current) => (pages.some((tab) => String(tab.id) === current) ? current : String(pages[0]?.id ?? '')));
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
    port.onMessage.addListener((data) => {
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
        .then((sections) => {
          if (!stale) port.postMessage({ id: id ?? 0, sections });
        })
        .catch((error) => {
          if (!stale) setStatus(String(error));
        });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [port, draft, id]);
  return (
    <div className="tools">
      <select
        aria-label={t('targetTab')}
        style={{ maxInlineSize: 'min(55vw, 420px)' }}
        value={target}
        disabled={!!port}
        onChange={(e) => setTarget(e.target.value)}
      >
        {tabs.map((tab) => (
          <option key={tab.id} value={tab.id}>
            {tab.title} · {tab.url}
          </option>
        ))}
      </select>
      <Button
        htmlType="button"
        disabled={!target && !port}
        onClick={() => {
          setStatus('');
          setPort(port ? undefined : browser.tabs.connect(Number(target), { name: 'preview', frameId: 0 }));
        }}
      >
        {t(port ? 'stopPreview' : 'livePreview')}
      </Button>
      <span role="status">{status}</span>
    </div>
  );
}
