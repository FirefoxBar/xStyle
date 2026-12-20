import {
  EditorSelection,
  type EditorState,
  Transaction,
} from '@uiw/react-codemirror';
import { t } from '../../../share/core/i18n';

function portNumber(port: number) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(t('errorGhostInvalidPort'));
  return port;
}

export async function discover(port: number, signal: AbortSignal) {
  const options = {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    targetAddressSpace: 'loopback',
  } as const;
  const response = await fetch(
    `http://localhost:${portNumber(port)}/`,
    options,
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const server = await response.json();
  if (Number(server.ProtocolVersion) !== 1) throw new Error('GT_fail_version');
  return `ws://localhost:${portNumber(server.WebSocketPort)}/`;
}

export function outgoing(state: EditorState, title: string, syntax: string) {
  return JSON.stringify({
    title,
    syntax,
    url: 'xstyle',
    text: state.doc.toString(),
    selections: state.selection.ranges.map(({ from, to }) => ({
      start: from,
      end: to,
    })),
  });
}

export function incoming(state: EditorState, message: string) {
  const { text, selections } = JSON.parse(message);
  if (
    (text === undefined && selections === undefined) ||
    (text !== undefined && typeof text !== 'string') ||
    (selections !== undefined && !Array.isArray(selections))
  )
    throw new Error(t('errorGhostMessageFormat'));
  const doc = text === undefined ? state.doc : state.toText(text);
  const selection = selections?.length
    ? EditorSelection.create(
        selections.map(({ start, end }: { start: number; end: number }) => {
          if (
            ![start, end].every(
              n => Number.isInteger(n) && n >= 0 && n <= doc.length,
            )
          )
            throw new Error(t('errorGhostSelection'));
          return EditorSelection.range(start, end);
        }),
      )
    : undefined;
  return {
    changes: state.doc.eq(doc)
      ? undefined
      : { from: 0, to: state.doc.length, insert: doc },
    selection,
    annotations: Transaction.remote.of(true),
    scrollIntoView: !!selection,
  };
}
