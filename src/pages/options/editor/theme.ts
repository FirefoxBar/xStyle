import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { palettes } from './palettes';

export function editorTheme(
  id: string,
  interfaceDark: boolean,
): 'light' | 'dark' | Extension {
  if (id === 'light' || id === 'dark') return id;
  for (const scheme of ['light', 'dark'] as const) {
    const palette = palettes[scheme].find(([key]) => key === id);
    if (!palette) continue;
    const [
      ,
      ,
      backgroundColor,
      color,
      selector,
      property,
      keyword,
      string,
      number,
      comment,
    ] = palette;
    const dark = scheme === 'dark';
    return [
      EditorView.theme(
        {
          '&': { backgroundColor, color, colorScheme: scheme },
          '.cm-content': { caretColor: color },
          '.cm-cursor, .cm-dropCursor': { borderLeftColor: color },
          '.cm-gutters': {
            backgroundColor,
            color: comment,
            borderRight: `1px solid ${comment}55`,
          },
          '.cm-activeLine, .cm-activeLineGutter': {
            backgroundColor: dark ? '#ffffff08' : '#00000008',
          },
          '.cm-activeLineGutter': { color },
          '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
            {
              backgroundColor: `${selector}44`,
            },
        },
        { dark },
      ),
      syntaxHighlighting(
        HighlightStyle.define([
          {
            tag: [
              tags.tagName,
              tags.className,
              tags.labelName,
              tags.attributeName,
            ],
            color: selector,
          },
          {
            tag: [
              tags.propertyName,
              tags.variableName,
              tags.function(tags.name),
            ],
            color: property,
          },
          { tag: [tags.keyword, tags.meta, tags.operator], color: keyword },
          { tag: [tags.string, tags.url], color: string },
          {
            tag: [tags.number, tags.unit, tags.color, tags.atom],
            color: number,
          },
          { tag: tags.comment, color: comment, fontStyle: 'italic' },
        ]),
      ),
    ];
  }
  return interfaceDark ? 'dark' : 'light';
}
