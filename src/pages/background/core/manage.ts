import { compile, parseStyleJSON } from '../../../share/core/compiler';
import { preferences } from '../../../share/core/prefs';
import { matchImports } from '../../../share/core/styles';
import type { Management } from '../../../share/pages/api';
import { stylesTransaction } from './db';
import { download } from './remote';
import { load, update } from './update';

export async function parseFile(text: string, filename: string) {
  if (/\.json$/i.test(filename) || (/^\s*[[{]/.test(text) && !/\.(css|less|s[ac]ss)$/i.test(filename))) {
    const data = JSON.parse(text);
    return Promise.all((Array.isArray(data) ? data : [data]).map((style) => parseStyleJSON(style)));
  }
  const type = /\.less$/i.test(filename) ? 'less' : /\.s[ac]ss$/i.test(filename) ? 'sass' : 'css';
  const style = await compile(text, { type });
  style.name ||= filename.replace(/\.(?:user\.)?(?:css|less|s[ac]ss)$/i, '');
  return [style];
}

export async function manage(message: Management, changed: () => void) {
  switch (message.action) {
    case 'download':
      return download(message.source, load);
    case 'update':
      return update(message.id, changed);
    case 'list':
      return { styles: await stylesTransaction(), settings: await preferences() };
    case 'settings':
      await preferences(message.patch);
      return;
    case 'parse':
      return parseFile(message.text, message.filename);
    case 'import': {
      const batch = await Promise.all(message.styles.map((s) => parseStyleJSON(s)));
      await stylesTransaction((store, styles) => {
        const matches = matchImports(batch, styles);
        for (const [index, style] of batch.entries()) {
          const existing = matches[index];
          if (existing) store.put({ ...style, id: existing.id });
          else store.add(style);
        }
      });
      break;
    }
    case 'save': {
      const style = await parseStyleJSON({ ...message.style, lastModified: Date.now() });
      let write: IDBRequest<IDBValidKey>;
      await stylesTransaction((store, styles) => {
        if (message.id == null) write = store.add(style);
        else {
          if (!styles.some((s) => s.id === message.id)) throw new Error('找不到要儲存的樣式');
          write = store.put({ ...style, id: message.id });
        }
      });
      changed();
      return Number(write!.result);
    }
    case 'remove':
    case 'autoUpdate':
    case 'toggle':
      await stylesTransaction((store, styles) => {
        const style = styles.find((s) => s.id === message.id);
        if (!style) throw new Error('找不到樣式');
        if (message.action === 'remove') store.delete(style.id);
        else if (message.action === 'autoUpdate') store.put({ ...style, autoUpdate: message.enabled });
        else store.put({ ...style, enabled: message.enabled });
      });
      break;
    default:
      throw new Error('不支援的操作');
  }
  changed();
}
