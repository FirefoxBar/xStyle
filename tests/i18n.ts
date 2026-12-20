import { readFileSync } from 'node:fs';

const messages = JSON.parse(
  readFileSync('locales/zh_CN/messages.json', 'utf8'),
) as Record<
  string,
  { message: string; placeholders?: Record<string, { content?: string }> }
>;

export function translate(key: string, args?: string[]) {
  const entry = messages[key];
  if (!entry) return '';
  let message = entry.message;
  const values = args ?? [];
  if (entry.placeholders)
    for (const [name, placeholder] of Object.entries(entry.placeholders)) {
      const content = (placeholder.content ?? '').replace(
        /\$(\d+)/g,
        (_, index: string) => values[Number(index) - 1] ?? '',
      );
      message = message.replaceAll(`$${name}$`, content);
    }
  return message.replace(
    /\$(\d+)/g,
    (_, index: string) => values[Number(index) - 1] ?? '',
  );
}

const i18n = { getMessage: translate };
const scope = globalThis as { chrome?: { i18n?: typeof i18n } };
scope.chrome ??= {};
scope.chrome.i18n ??= i18n;
