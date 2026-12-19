import { defineConfig } from 'wxt';

const sameId = process.env.npm_lifecycle_event === 'build:same-id';
const storeKey =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAksuuyPM5L9R5NoXf8sGDEbu2RQ58587qGckJetNTNFJr9Unx3OFVa1VhQg0U40PsBZ6jxNMpNMdIqZPu7bwxU+Gs8YfJBFsgSMS/Z4QaGIRXPscDlRpu02K701GQB7u2KY5s1oR3KA9xK8YgQy2udGzcDpdrO8rPFQVQ0hS+sUOUr3FDFHrfNJCXc0fOGEZbn2sObwO5k+hLQnJq8x3YTSH19Wssb/5WKYr6TpYj9UHG2TGll0nuaN9UAJYkjzGo0P90sn/P4yOn6I8p1/b3sRjHY3uqDe5vVqC3XyRhY7NCZmcuaMt2swEgDt4JRcjFDYBLcDX3CfiiFkBogcMKUQIDAQAB';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  imports: false,
  vite: () => ({
    plugins: [
      {
        name: 'xstyle-mv3-compilers',
        enforce: 'pre',
        transform(code, id) {
          if (id.endsWith('/lodash/_root.js')) return 'module.exports = globalThis;';
          if (id.endsWith('/sass/sass.dart.js')) {
            // Dart 產生的函式只接受套件內的字串常值，建置時轉成一般函式。
            return code.replace(/new self\.Function\([^\n]*?["']\)/g, (source) => {
              const node = this.parse(source).body[0];
              if (node?.type === 'ExpressionStatement' && node.expression.type === 'NewExpression') {
                const [arg, body] = node.expression.arguments;
                if (arg?.type === 'Literal' && body?.type === 'Literal' && node.expression.arguments.length === 2) {
                  return `(function(${arg.value}) {${body.value}\n})`;
                }
              }
              throw new Error('Sass 函式格式已改變，請檢查套件的內容安全政策相容性');
            });
          }
          if (id.endsWith('/less/lib/less/less-error.js')) {
            // 不執行外掛，無須建立匿名函式推算外掛錯誤行號。
            return code.replace(/const func = new Function[\s\S]*?(?=if \(found\))/, 'const lineAdjust = 0;\n');
          }
          if (/\/less\/lib\/less\/(tree\/js-eval-node|environment\/abstract-plugin-loader)\.js$/.test(id)) {
            return code.replace(/new Function\(.+\);/g, '() => { throw new Error("不支援 Less 腳本或外掛"); };');
          }
        },
      },
    ],
  }),
  outDirTemplate: sameId ? 'chrome-same-id' : '{{browser}}-mv{{manifestVersion}}',
  manifest: ({ browser }) => ({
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
      : browser === 'chrome' && sameId
        ? { key: storeKey }
        : {}),
  }),
});
