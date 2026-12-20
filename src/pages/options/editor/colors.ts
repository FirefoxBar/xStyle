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
import {
  expandHex,
  formatColor,
  type ParsedColor,
  parseColor,
} from '@/share/core/color';

export { expandHex };

class Swatch extends WidgetType {
  private root?: Root;
  private disposed = false;
  constructor(
    readonly code: string,
    readonly parsed: ParsedColor,
  ) {
    super();
  }
  override eq(other: Swatch) {
    return this.code === other.code;
  }
  toDOM(view: EditorView) {
    const dom = document.createElement('span');
    dom.className = 'cm-swatch';
    const root = createRoot(dom);
    this.root = root;
    void import('@/share/components/color-swatch').then(
      ({ DeferredColorSwatch }) => {
        if (this.disposed) return;
        root.render(
          createElement(DeferredColorSwatch, {
            value: this.parsed.hex,
            label: this.code,
            onCommit: hex => {
              if (hex === this.parsed.hex) return;
              const next = formatColor(hex, this.parsed.style);
              if (next === this.code) return;
              const from = view.posAtDOM(dom);
              const to = from + this.code.length;
              if (view.state.sliceDoc(from, to) !== this.code) return;
              view.dispatch({
                changes: { from, to, insert: next },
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
  const tree = syntaxTree(view.state);
  for (const { from, to } of view.visibleRanges) {
    for (const match of view.state
      .sliceDoc(from, to)
      .matchAll(
        /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\brgba?\([^()]{0,256}\)/gi,
      )) {
      const code = match[0];
      const start = from + match.index;
      const parsed = parseColor(code);
      if (!parsed) continue;
      if (parsed.style === 'hex') {
        if (tree.resolveInner(start + 1).name !== 'ColorLiteral') continue;
      } else {
        const callee = tree.resolveInner(start + 1);
        const call = callee.parent;
        if (
          callee.name !== 'Callee' ||
          callee.from !== start ||
          call?.name !== 'CallExpression' ||
          call.from !== start ||
          call.to !== start + code.length
        )
          continue;
      }
      ranges.push(
        Decoration.widget({ widget: new Swatch(code, parsed), side: -1 }).range(
          start,
        ),
      );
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
