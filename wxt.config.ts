import { defineConfig } from 'wxt';

const storeKey =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAksuuyPM5L9R5NoXf8sGDEbu2RQ58587qGckJetNTNFJr9Unx3OFVa1VhQg0U40PsBZ6jxNMpNMdIqZPu7bwxU+Gs8YfJBFsgSMS/Z4QaGIRXPscDlRpu02K701GQB7u2KY5s1oR3KA9xK8YgQy2udGzcDpdrO8rPFQVQ0hS+sUOUr3FDFHrfNJCXc0fOGEZbn2sObwO5k+hLQnJq8x3YTSH19Wssb/5WKYr6TpYj9UHG2TGll0nuaN9UAJYkjzGo0P90sn/P4yOn6I8p1/b3sRjHY3uqDe5vVqC3XyRhY7NCZmcuaMt2swEgDt4JRcjFDYBLcDX3CfiiFkBogcMKUQIDAQAB';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  imports: false,
  outDirTemplate:
    process.env.npm_lifecycle_event === 'build:same-id' ? 'chrome-same-id' : '{{browser}}-mv{{manifestVersion}}',
  manifest: ({ browser, mode }) => ({
    name: '__MSG_extName__',
    description: '__MSG_description__',
    default_locale: 'en',
    icons: { 128: 'images/128.png' },
    action: { default_title: '__MSG_extName__', default_icon: { 128: 'images/128.png' } },
    permissions: ['storage', 'contextMenus', 'webNavigation', 'scripting', 'alarms'],
    host_permissions: ['*://*/*', 'file:///*'],
    commands: {
      openManage: { description: '__MSG_openManage__' },
      styleDisableAll: { description: '__MSG_disableAllStyles__' },
    },
    ...(browser === 'firefox'
      ? { browser_specific_settings: { gecko: { id: 'xstyle@addon.firefoxcn.net', strict_min_version: '128.0' } } }
      : browser === 'chrome' && mode === 'same-id'
        ? { key: storeKey }
        : {}),
  }),
});
