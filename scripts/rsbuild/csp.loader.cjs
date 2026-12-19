const acorn = require('acorn');

function replaceSass(source) {
  let ast;
  try {
    ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script' });
  } catch (_) {
    ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  }
  const edits = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'NewExpression' &&
      node.callee &&
      node.callee.type === 'MemberExpression' &&
      node.callee.object &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'self' &&
      node.callee.property &&
      node.callee.property.name === 'Function'
    ) {
      const [arg, body] = node.arguments;
      if (
        node.arguments.length === 2 &&
        arg &&
        arg.type === 'Literal' &&
        body &&
        body.type === 'Literal' &&
        typeof arg.value === 'string' &&
        typeof body.value === 'string'
      ) {
        edits.push({
          start: node.start,
          end: node.end,
          text: `(function(${arg.value}) {${body.value}\n})`,
        });
      } else {
        throw new Error('Sass 函式格式已改變，請檢查套件的內容安全政策相容性');
      }
    }
    for (const key of Object.keys(node)) {
      if (
        key === 'start' ||
        key === 'end' ||
        key === 'loc' ||
        key === 'range'
      ) {
        continue;
      }
      const value = node[key];
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value.type === 'string') walk(value);
    }
  })(ast);
  edits.sort((a, b) => b.start - a.start);
  let result = source;
  for (const edit of edits) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result;
}

module.exports = function (source) {
  this.cacheable?.();
  const id = this.resourcePath.replace(/\\/g, '/');
  if (id.endsWith('/sass/sass.dart.js')) {
    // Dart 產生的函式只接受套件內的字串常值，建置時轉成一般函式。
    return replaceSass(source);
  }
  if (id.endsWith('/less/lib/less/less-error.js')) {
    // 不執行外掛，無須建立匿名函式推算外掛錯誤行號。
    return source.replace(
      /const func = new Function[\s\S]*?(?=if \(found\))/,
      'const lineAdjust = 0;\n',
    );
  }
  if (
    /\/less\/lib\/less\/(tree\/js-eval-node|environment\/abstract-plugin-loader)\.js$/.test(
      id,
    )
  ) {
    return source.replace(
      /new Function\(.+\);/g,
      '() => { throw new Error("不支援 Less 腳本或外掛"); };',
    );
  }
  return source;
};
