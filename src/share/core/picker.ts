import type { Runtime } from 'webextension-polyfill';

export function selectorFor(target: Element) {
  const path: string[] = [];
  for (let node: Element | null = target; node; node = node.parentElement) {
    const tag = CSS.escape(node.localName);
    const candidates = node.id ? [`#${CSS.escape(node.id)}`] : [];
    if (node.classList.length)
      candidates.push(
        `${tag}.${Array.from(node.classList, CSS.escape).join('.')}`,
      );
    candidates.push(tag);
    for (const part of candidates) {
      const selector = [part, ...path].join(' > ');
      const matches = document.querySelectorAll(selector);
      if (matches.length === 1 && matches[0] === target) return selector;
    }
    const parent = node.parentElement;
    path.unshift(
      parent
        ? `${tag}:nth-child(${Array.from(parent.children).indexOf(node) + 1})`
        : tag,
    );
  }
  return path.join(' > ');
}

export function pickElement(port: Runtime.Port) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const box = document.createElement('div');
  box.style.cssText =
    'all:initial;position:fixed;pointer-events:none;z-index:2147483647;outline:2px solid #1680ff;background:#1680ff33';
  document.documentElement.append(box);
  controller.signal.onabort = () => box.remove();
  port.onDisconnect.addListener(() => controller.abort());
  window.addEventListener(
    'pagehide',
    () => {
      controller.abort();
      port.disconnect();
    },
    options,
  );
  window.addEventListener(
    'pointermove',
    event => {
      if (!(event.target instanceof Element)) return;
      const { x, y, width, height } = event.target.getBoundingClientRect();
      Object.assign(box.style, {
        transform: `translate(${x}px,${y}px)`,
        left: '0',
        top: '0',
        width: `${width}px`,
        height: `${height}px`,
      });
    },
    options,
  );
  window.addEventListener(
    'keydown',
    event => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      event.preventDefault();
      controller.abort();
      port.postMessage(null);
    },
    options,
  );
  window.addEventListener(
    'click',
    event => {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      controller.abort();
      port.postMessage({
        selector: selectorFor(event.target),
        url: location.href,
      });
    },
    options,
  );
  return () => {
    controller.abort();
    port.disconnect();
  };
}
