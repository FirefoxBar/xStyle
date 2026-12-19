import { syntaxTree } from '@codemirror/language';
import type { Diagnostic } from '@codemirror/lint';
import type { EditorState } from '@codemirror/state';
import type { BasicStyle, Settings } from '../../../share/core/types';

export function issues(state: EditorState, label: string) {
  const errors: Diagnostic[] = [];
  syntaxTree(state).iterate({
    enter({ type, from, to, node }) {
      if (!type.isError) return;
      // CodeMirror 以一般查詢解析範圍參數，交由儲存時的 @-moz-document 解析器檢查。
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (parent.name === 'Block') break;
        if (
          parent.name === 'AtRule' &&
          state.sliceDoc(parent.from, parent.from + 14).toLowerCase() === '@-moz-document'
        )
          return;
      }
      const line = state.doc.lineAt(from);
      errors.push({
        from,
        to,
        severity: 'error',
        message: `${label} ${line.number}:${from - line.from + 1} · ${line.text.trim().slice(0, 100)}`,
      });
    },
  });
  return errors;
}

export async function beautify(code: string, type: BasicStyle['type'], settings: Settings) {
  const [{ format }, postcss] = await Promise.all([import('prettier/standalone'), import('prettier/plugins/postcss')]);
  return format(code, {
    parser: type === 'sass' ? 'scss' : type,
    plugins: [postcss],
    tabWidth: settings['editor.tabSize'],
    useTabs: settings['editor.indentWithTabs'],
  });
}
