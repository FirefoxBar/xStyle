import { applicableCss } from '../../../share/core/styles';
import type { SavedStyle } from '../../../share/core/types';
import type { Applied } from '../../../share/pages/api';

export async function reconcile(
  applied: Applied[],
  styles: SavedStyle[],
  url: string,
  change: (method: 'removeCSS' | 'insertCSS', sheet: Applied) => Promise<void>,
) {
  const desired: Applied[] = [];
  for (const style of styles) {
    if (!style.enabled) continue;
    const css = applicableCss(style, url);
    // 相同的 CSS 也要能按样式 ID 分别移除。
    if (css)
      desired.push({
        id: style.id,
        css: `/*xStyle:${style.id}*/\n${css}`,
        origin: 'AUTHOR',
      });
  }
  let start = 0;
  while (start < applied.length && applied[start]!.css === desired[start]?.css)
    start++;
  try {
    while (applied.length > start) {
      await change('removeCSS', applied.at(-1)!);
      applied.pop();
    }
    for (const sheet of desired.slice(start)) {
      await change('insertCSS', sheet);
      applied.push(sheet);
    }
    return { applied };
  } catch (error) {
    return { applied, error: String(error) };
  }
}
