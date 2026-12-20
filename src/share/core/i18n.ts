type I18n = {
  getMessage(messageName: string, substitutions?: string | string[]): string;
};

function getI18n() {
  const scope = globalThis as {
    browser?: { i18n?: I18n };
    chrome?: { i18n?: I18n };
  };
  return scope.browser?.i18n ?? scope.chrome?.i18n;
}

export function t(key: string, args?: string[]) {
  const i18n = getI18n();
  const message =
    typeof i18n?.getMessage === 'function' ? i18n.getMessage(key, args) : '';
  return message || key;
}
