import { syntaxTree } from '@codemirror/language';
import {
  Decoration,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

export function expandHex(code: string) {
  return code.length <= 5 ? code.replace(/[\da-f]/gi, '$&$&') : code;
}

class Swatch extends WidgetType {
  private root?: Root;
  private disposed = false;
  constructor(readonly code: string) {
    super();
  }
  override eq(other: Swatch) {
    return this.code === other.code;
  }
  toDOM(view: EditorView) {
    const dom = document.createElement('span');
    dom.className = 'cm-swatch';
    const expanded = expandHex(this.code);
    const root = createRoot(dom);
    this.root = root;
    void import('@/share/components/color-swatch').then(
      ({ DeferredColorSwatch }) => {
        if (this.disposed) return;
        root.render(
          createElement(DeferredColorSwatch, {
            value: expanded,
            label: this.code,
            onCommit: hex => {
              const from = view.posAtDOM(dom);
              const to = from + this.code.length;
              if (view.state.sliceDoc(from, to) !== this.code) return;
              if (hex === expanded) return;
              view.dispatch({
                changes: { from, to, insert: hex },
              });
            },
          }),
        );
      },
    );
    return dom;
  }
  override destroy() {
    this.disposed = true;
    this.root?.unmount();
    this.root = undefined;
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
