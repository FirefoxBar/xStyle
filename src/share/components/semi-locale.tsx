import '@douyinfe/semi-ui/lib/es/_base/base.css';
import LocaleProvider from '@douyinfe/semi-ui/lib/es/locale/localeProvider';
import de from '@douyinfe/semi-ui/lib/es/locale/source/de';
import en from '@douyinfe/semi-ui/lib/es/locale/source/en_US';
import fr from '@douyinfe/semi-ui/lib/es/locale/source/fr';
import pl from '@douyinfe/semi-ui/lib/es/locale/source/pl_PL';
import pt from '@douyinfe/semi-ui/lib/es/locale/source/pt_BR';
import ru from '@douyinfe/semi-ui/lib/es/locale/source/ru_RU';
import sv from '@douyinfe/semi-ui/lib/es/locale/source/sv_SE';
import zh from '@douyinfe/semi-ui/lib/es/locale/source/zh_CN';
import tw from '@douyinfe/semi-ui/lib/es/locale/source/zh_TW';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { type ReactNode, useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import { preferences } from '../core/prefs';
import { request, type Snapshot } from '../pages/api';
import { Banner, Spin } from './ui';
import './page.css';

const lang = browser.i18n.getUILanguage();
const locales: Record<string, typeof en> = { de, en, fr, pl, pt, ru, sv, zh };
const locale = /^zh-(TW|HK|Hant)/i.test(lang)
  ? tw
  : (locales[lang.split('-')[0]!] ?? en);
document.documentElement.lang = lang;

export function report(error: unknown) {
  Toast.error(String(error));
}

export default function SemiLocale({
  children,
}: {
  children: (data: Snapshot, dark: boolean) => ReactNode;
}) {
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState('');
  const [dark, setDark] = useState(false);
  const mode = data?.settings['dark-mode'];
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    function apply() {
      const enabled = mode === 'on' || (mode !== 'off' && media.matches);
      document.body.setAttribute('theme-mode', enabled ? 'dark' : 'light');
      setDark(enabled);
    }
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [mode]);
  useEffect(() => {
    let version = 0;
    async function refresh() {
      const current = ++version;
      const result = await request({ action: 'list' });
      if (current === version) {
        setData(result);
        setError('');
      }
    }
    function changed(message: unknown) {
      if (message === 'changed') void refresh().catch(report);
    }
    browser.runtime.onMessage.addListener(changed);
    void preferences(undefined, localStorage)
      .then(refresh)
      .catch(reason => setError(String(reason)));
    return () => browser.runtime.onMessage.removeListener(changed);
  }, []);
  return (
    <LocaleProvider locale={locale}>
      {error ? (
        <div className="loading-screen">
          <Banner type="danger" description={error} closeIcon={null} />
        </div>
      ) : data ? (
        children(data, dark)
      ) : (
        <div className="loading-screen">
          <Spin size="large" />
        </div>
      )}
    </LocaleProvider>
  );
}
