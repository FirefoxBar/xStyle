import { compile, parseStyleJSON } from '../../../share/core/compiler';
import { t } from '../../../share/core/i18n';
import { preferences } from '../../../share/core/prefs';
import { revision } from '../../../share/core/recovery';
import { matchImports } from '../../../share/core/styles';
import type { Management } from '../../../share/pages/api';
import { replaceStyles, stylesTransaction } from './db';
import { download } from './remote';
import { check, load, update } from './update';

export async function parseFile(text: string, filename: string) {
  if (
    /\.json$/i.test(filename) ||
    (/^\s*[[{]/.test(text) && !/\.(css|less|s[ac]ss)$/i.test(filename))
  ) {
    const data = JSON.parse(text);
    const styles = Array.isArray(data) ? data : [data];
    if (styles[0]?.settings && !styles[0].name && !styles[0].id) styles.shift();
    return Promise.all(styles.map(style => parseStyleJSON(style)));
  }
  const type = /\.less$/i.test(filename)
    ? 'less'
    : /\.s[ac]ss$/i.test(filename)
      ? 'sass'
      : 'css';
  const style = await compile(text, { type });
  style.name ||= filename.replace(/\.(?:user\.)?(?:css|less|s[ac]ss)$/i, '');
  return [style];
}

export async function manage(message: Management, changed: () => void) {
  switch (message.action) {
    case 'download':
      return download(message.source, load);
    case 'check':
      return check(message.id);
    case 'update':
      return update(message.comparison, changed);
    case 'preview':
      return (await compile(message.style.code, message.style)).sections;
    case 'list':
      return {
        styles: await stylesTransaction(),
        settings: await preferences(),
      };
    case 'settings':
      await preferences(message.patch);
      return;
    case 'parse':
      return parseFile(message.text, message.filename);
    case 'import': {
      const batch = await Promise.all(
        message.styles.map(s => parseStyleJSON(s)),
      );
      const writes: IDBRequest<IDBValidKey>[] = [];
      await replaceStyles(
        styles => matchImports(batch, styles),
        (store, matches) => {
          for (const [index, style] of batch.entries()) {
            const existing = matches[index];
            if (existing) writes.push(store.put({ ...style, id: existing.id }));
            else writes.push(store.add(style));
          }
        },
      );
      changed();
      return writes.map(write => Number(write.result));
    }
    case 'save': {
      const style = await parseStyleJSON({
        ...message.style,
        lastModified: Date.now(),
      });
      let write: IDBRequest<IDBValidKey>;
      await replaceStyles(
        styles => [styles.find(s => s.id === message.id)],
        (store, [current]) => {
          if (message.id == null) write = store.add(style);
          else {
            if (!current) throw new Error(t('errorStyleNotFoundToSave'));
            write = store.put({ ...style, id: message.id });
          }
        },
      );
      changed();
      return Number(write!.result);
    }
    case 'restore': {
      const record = await revision(message.key);
      if (!record) throw new Error(t('errorRevisionNotFound'));
      const { style } = record;
      await replaceStyles(
        styles => [styles.find(s => s.id === style.id)],
        (store, [current]) => {
          if (message.deleted && current)
            throw new Error(t('errorStyleAlreadyRestored'));
          store.put({ ...style, lastModified: Date.now() });
        },
      );
      break;
    }
    case 'remove':
      await replaceStyles(
        styles => [styles.find(s => s.id === message.id)],
        (store, [style]) => {
          if (!style) throw new Error(t('errorStyleNotFound'));
          store.delete(style.id);
        },
      );
      break;
    case 'autoUpdate':
    case 'toggle':
      await stylesTransaction((store, styles) => {
        const style = styles.find(s => s.id === message.id);
        if (!style) throw new Error(t('errorStyleNotFound'));
        if (message.action === 'autoUpdate')
          store.put({ ...style, autoUpdate: message.enabled });
        else store.put({ ...style, enabled: message.enabled });
      });
      break;
    default:
      throw new Error(t('errorUnsupportedOperation'));
  }
  changed();
}
