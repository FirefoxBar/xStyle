import {
  type CompletionContext,
  snippetCompletion,
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { Diagnostic } from '@codemirror/lint';
import type { EditorState } from '@codemirror/state';
import type {
  BasicStyle,
  properties,
  Settings,
} from '../../../share/core/types';

export function issues(
  state: EditorState,
  label: string,
  unsupported?: string,
) {
  const errors: Diagnostic[] = [];
  syntaxTree(state).iterate({
    enter({ type, from, to, node }) {
      if (
        unsupported &&
        type.name === 'Declaration' &&
        node.firstChild?.name === 'PropertyName'
      ) {
        const name = state.sliceDoc(from, node.firstChild.to);
        const value = state
          .sliceDoc(node.firstChild.to, to)
          .replace(/^\s*:\s*/, '')
          .replace(/\s*!important\s*$/i, '');
        if (value && !/[$@{}]|\/\*/.test(value) && !CSS.supports(name, value)) {
          errors.push({
            from,
            to,
            severity: 'warning',
            message: `${unsupported}：${name}: ${value}`,
          });
        }
      }
      if (!type.isError) return;
      // CodeMirror 按普通查询解析范围参数，交由保存时的 @-moz-document 解析器检查。
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (parent.name === 'Block') break;
        if (
          parent.name === 'AtRule' &&
          state.sliceDoc(parent.from, parent.from + 14).toLowerCase() ===
            '@-moz-document'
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

export function completions(context: CompletionContext) {
  const token = context.matchBefore(/(?:--|[$@])?[\w-]*/);
  if (!token || (!context.explicit && !token.text)) return null;
  const code = context.state.doc.toString();
  const names = new Set<string>();
  for (const match of code.matchAll(/(?:^|[\s;{])((?:--|[$@])[\w-]+)\s*:/g))
    names.add(match[1]!);
  for (const match of code.matchAll(/^\s*@var\s+\w+\s+([\w-]+)/gm)) {
    const processor = code.match(/^\s*@preprocessor\s+(\w+)/m)?.[1];
    names.add(
      (processor === 'less' ? '@' : processor === 'scss' ? '$' : '--') +
        match[1],
    );
  }
  const inVar = context.matchBefore(/var\(\s*[\w-]*$/);
  return {
    from: token.from,
    options: [
      ...Array.from(names, label => ({
        label,
        type: 'variable',
        apply:
          label.startsWith('--') && !inVar && !token.text.startsWith('--')
            ? `var(${label})`
            : label,
      })),
      snippetCompletion('@media (${condition}) {\n\t${}\n}', {
        label: '@media',
        type: 'snippet',
      }),
      snippetCompletion('@-moz-document domain("${domain}") {\n\t${}\n}', {
        label: '@-moz-document',
        type: 'snippet',
      }),
      snippetCompletion(':root {\n\t--${name}: ${value};\n}', {
        label: ':root',
        type: 'snippet',
      }),
      snippetCompletion(
        'display: flex;\njustify-content: ${center};\nalign-items: ${center};',
        {
          label: 'flex',
          type: 'snippet',
        },
      ),
    ],
  };
}

export function ruleChange(
  state: EditorState,
  scope?: { kind: (typeof properties)[keyof typeof properties]; value: string },
  selector?: string,
) {
  const selected = state.selection.main;
  const wrap = !selector && !selected.empty;
  const from = wrap ? selected.from : state.doc.length;
  const prefix = wrap || !from ? '' : '\n\n';
  const head = scope
    ? `@-moz-document ${scope.kind}(${JSON.stringify(scope.value)}) {\n  `
    : '';
  const body = selector
    ? `${selector} {\n    `
    : wrap
      ? state.sliceDoc(from, selected.to)
      : '';
  const open = prefix + head + body;
  const insert = open + (selector ? '\n  }' : '') + (scope ? '\n}' : '');
  return {
    changes: { from, to: wrap ? selected.to : from, insert },
    selection: { anchor: from + open.length },
    scrollIntoView: true,
  };
}

export async function beautify(
  code: string,
  type: BasicStyle['type'],
  settings: Settings,
) {
  const [{ format }, postcss] = await Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/postcss'),
  ]);
  return format(code, {
    parser: type === 'sass' ? 'scss' : type,
    plugins: [postcss],
    tabWidth: settings['editor.tabSize'],
    useTabs: settings['editor.indentWithTabs'],
  });
}
