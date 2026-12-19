import { syntaxTree } from '@codemirror/language';
import {
  Decoration,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';

export function expandHex(code: string) {
  return code.length <= 5 ? code.replace(/[\da-f]/gi, '$&$&') : code;
}

class Swatch extends WidgetType {
  constructor(readonly code: string) {
    super();
  }
  override eq(other: Swatch) {
    return this.code === other.code;
  }
  toDOM(view: EditorView) {
    const input = document.createElement('input');
    const expanded = expandHex(this.code);
    input.type = 'color';
    input.value = expanded.slice(0, 7);
    input.className = 'cm-swatch';
    input.setAttribute('aria-label', this.code);
    input.onchange = () => {
      const from = view.posAtDOM(input);
      const to = from + this.code.length;
      if (view.state.sliceDoc(from, to) === this.code)
        view.dispatch({
          changes: { from, to, insert: input.value + expanded.slice(7) },
        });
    };
    return input;
  }
}

function swatches(view: EditorView) {
  const ranges = [];
  for (const { from, to } of view.visibleRanges) {
    for (const match of view.state
      .sliceDoc(from, to)
      .matchAll(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b/gi)) {
      const start = from + match.index;
      if (
        syntaxTree(view.state).resolveInner(start + 1).name === 'ColorLiteral'
      ) {
        ranges.push(
          Decoration.widget({ widget: new Swatch(match[0]), side: -1 }).range(
            start,
          ),
        );
      }
    }
  }
  return Decoration.set(ranges);
}

export const colors = ViewPlugin.fromClass(
  class {
    decorations;
    constructor(view: EditorView) {
      this.decorations = swatches(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      )
        this.decorations = swatches(update.view);
    }
  },
  { decorations: plugin => plugin.decorations },
);
