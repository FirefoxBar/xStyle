import { useState } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { IconPlus, IconSearch } from '@douyinfe/semi-icons';
import { request, t, type Snapshot } from '@/share/pages/api';
import { report } from '@/share/components/semi-locale';
import type { SavedStyle } from '@/share/core/types';
import StyleCard from './style-card';

export default function Styles({ styles, settings, chooseFile }: Snapshot & { chooseFile: () => void }) {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const order = settings['manage.sort'];
  const list = styles.filter((s) =>
    [s.name, s.author, s.url, s.code].some((text) => text?.toLowerCase().includes(query.toLowerCase())),
  );
  list.sort((a, b) => {
    if (order === 'name') return a.name.localeCompare(b.name);
    if (order === 'modified') return b.lastModified - a.lastModified;
    if (order === 'status') return Number(b.enabled) - Number(a.enabled);
    return a.id - b.id;
  });
  async function update(batch: SavedStyle[]) {
    setBusy(true);
    let count = 0;
    const errors: string[] = [];
    for (const { id, name } of batch) {
      try {
        if (await request({ action: 'update', id })) count++;
      } catch (reason) {
        errors.push(`${name}：${reason}`);
      }
    }
    if (errors.length) report(errors.join('\n'));
    else
      Toast.success(
        count
          ? `${t('updateCompleted')} ${count}`
          : t(batch.length === 1 ? 'updateCheckSucceededNoUpdate' : 'updateAllCheckSucceededNoUpdate'),
      );
    setBusy(false);
  }
  const remote = styles.filter((s) => s.updateUrl);
  return (
    <>
      <header>
        <h1>
          {t('manageHeading')} · {list.length}
        </h1>
        <div className="tools">
          <Button loading={busy} disabled={!remote.length} onClick={() => update(remote)}>
            {t('updateAllStyles')}
          </Button>
          <Button onClick={chooseFile}>{t('installFromFile')}</Button>
          <Button icon={<IconPlus />} theme="solid" onClick={() => location.assign('?action=add')}>
            {t('addStyleTitle')}
          </Button>
        </div>
      </header>
      <div className="tools">
        <Input
          prefix={<IconSearch />}
          placeholder={t('search')}
          aria-label={t('search')}
          value={query}
          onChange={setQuery}
          showClear
          style={{ maxWidth: 320 }}
        />
        <select
          aria-label={t('sortStyles')}
          value={order}
          onChange={(e) => request({ action: 'settings', patch: { 'manage.sort': e.target.value } }).catch(report)}
        >
          {['Id', 'Name', 'Modified', 'Status'].map((key) => (
            <option value={key.toLowerCase()} key={key}>
              {t(`sortStylesBy${key}`)}
            </option>
          ))}
        </select>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(340px,100%),1fr))', gap: 16 }}>
        {list.map((style) => (
          <StyleCard key={style.id} style={style} busy={busy} update={() => update([style])} />
        ))}
      </div>
    </>
  );
}
