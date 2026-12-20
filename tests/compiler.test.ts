import assert from 'node:assert/strict';
import test from 'node:test';
import './i18n';
import { compile, parseStyleJSON } from '../src/share/core/compiler';
import { sectionAppliesToUrl } from '../src/share/core/styles';
import { shareStyle, userStyle } from '../src/share/core/userstyle';

test('UserCSS 变量保留默认值、单位、范围及个人值，导出时不带个人值', async () => {
  const sourceCode = `/* ==UserStyle==
@name UserCSS
@preprocessor default
@var color accent "Accent" #fff
@var select layout "Layout" {"small":"1em","large*":"2em"}
@var range gap "Gap" [4,0,16,1,"px"]
@var checkbox flag "Flag" 0
==/UserStyle== */
@-moz-document domain("example.com") { body { color:var(--accent); } }`;
  const style = await parseStyleJSON({
    id: 18,
    name: 'Test',
    customName: 'Local',
    sourceCode,
    sections: [{ code: '' }],
    usercssData: { vars: { gap: { value: 8 }, flag: { value: 1 } } },
  });
  assert.equal(style.name, 'Local');
  assert.equal(style.sections.length, 1);
  assert.deepEqual(style.sections[0]!.domains, ['example.com']);
  assert.match(style.sections[0]!.code, /--gap: 8px/);
  assert.match(style.sections[0]!.code, /--layout: 2em/);
  assert.match(style.sections[0]!.code, /--flag: 1/);
  const shared = await compile(userStyle(shareStyle(style)));
  assert.match(shared.sections[0]!.code, /--gap: 4px/);
  await assert.rejects(
    parseStyleJSON({ sourceCode, exclusions: ['https://example.com/'] }),
    /Stylus/,
  );
  await assert.rejects(parseStyleJSON(style, { gap: '88' }), /范围/);
});

test('UserCSS 对应 Less、SCSS 及 USO 的变量', async () => {
  for (const [processor, variable] of [
    ['less', '@size'],
    ['scss', '$size'],
    ['uso', '/*[[size]]*/'],
  ]) {
    const style = await compile(`/* ==UserStyle==
@preprocessor ${processor}
@var number size "Size" [5,"px"]
==/UserStyle== */
p {width:${variable}}`);
    assert.match(style.sections[0]!.code, /width:\s*5px/);
  }
});

test('UserStyle 再次导入保留定义与来源，不夹带个人图片及已选值', async () => {
  const style = await compile(`/* ==UserStyle==
@name Demo
@version 1
@author Author
@advanced text caption "Title" "Hello"
@advanced image bg "Image" {
 a "A" "https://example.com/a.png"
}
@advanced dropdown layout "Layout" {
 a "A" <<<EOT
@media print {p{color:blue}} EOT;
}
==/UserStyle== */
body{background:url(/*[[bg]]*/)} /*[[layout]]*/`);
  style.advanced.saved.bg = 'data:image/png;base64,private';
  style.advanced.item.caption = {
    type: 'text',
    title: '"文字"',
    default: '"Hi"',
  };
  style.updateUrl = 'https://example.com/style.css';
  const local = await parseStyleJSON({ ...style, code: userStyle(style) });
  assert.match(JSON.stringify(local.sections), /private/);
  const shared = shareStyle(local);
  assert.doesNotMatch(JSON.stringify(shared), /private|"saved"|"sections"/);
  const json = await parseStyleJSON(JSON.parse(JSON.stringify(shared)));
  assert.match(json.sections[0]!.code, /example\.com\/a\.png/);
  assert.equal(json.name, local.name);
  const text = userStyle(shared, style.code);
  assert.doesNotMatch(text, /private/);
  assert.match(text, /@version 1/);
  const again = await compile(text);
  assert.equal(again.author, style.author);
  assert.equal(again.updateUrl, style.updateUrl);
  assert.match(again.originalMd5!, /^[\da-f]{32}$/);
  assert.deepEqual(again.advanced.item, style.advanced.item);
  assert.match(again.sections[0]!.code, /example\.com\/a\.png/);
  assert.equal(userStyle(again), text);
});

test('精确网址不外溢，源代码顺序及条件不丢失', async () => {
  const { sections } = await compile(`body{color:blue}
    @-moz-document url("https://a.example/") {body{color:red}}
    @-moz-document domain ('b.example'), exclude (".*private") {p{color:black}}
    body{background:white}`);
  assert.equal(sections.length, 4);
  assert.ok(sections[1] && sections[2]);
  assert.equal(sectionAppliesToUrl(sections[1], 'https://a.example/'), true);
  assert.equal(sectionAppliesToUrl(sections[1], 'https://b.example/'), false);
  assert.equal(sectionAppliesToUrl(sections[2], 'https://b.example/'), true);
  assert.equal(sectionAppliesToUrl(sections[2], 'https://a.example/'), false);
  assert.equal(
    sectionAppliesToUrl(sections[2], 'https://b.example/private'),
    false,
  );
  await assert.rejects(
    compile('@-moz-document foo("x"){body{color:red}}'),
    /无效/,
  );
  await assert.rejects(compile('@-moz-document regexp("("){body{color:red}}'));
});

test('UserStyle 保留更新信息，支持高级默认值、保存值及循环检查', async () => {
  const source = `/* ==UserStyle==
@name Demo
@updateURL https://a.example/a.css
@advanced color accent "Accent" #ff0000
@advanced dropdown layout "Layout" {
  wide "Wide" <<<EOT
  width:100%; EOT;
}
==/UserStyle== */
body{color:/*[[accent]]*/; /*[[layout]]*/}`;
  const style = await compile(source);
  assert.equal(style.name, 'Demo');
  assert.equal(style.updateUrl, 'https://a.example/a.css');
  assert.match(style.sections[0]!.code, /#ff0000; width:100%/);
  assert.match(
    (await parseStyleJSON(style, { accent: 'blue' })).sections[0]!.code,
    /color:blue/,
  );
  await assert.rejects(
    parseStyleJSON(style, { accent: '/*[[accent]]*/' }),
    /循环/,
  );
});

test('接受无高级设置的 JSON 及旧片段，拒绝无效范围', async () => {
  const simple = await parseStyleJSON({
    name: 'Demo',
    code: 'body{color:red}',
  });
  assert.equal(simple.sections.length, 1);
  const legacy = await parseStyleJSON({
    name: 'Demo',
    sections: [{ code: simple.code, domains: ['a.example'] }],
  });
  assert.deepEqual(legacy.sections[0]!.domains, ['a.example']);
  await assert.rejects(
    parseStyleJSON({
      name: 'Demo',
      sections: [{ code: simple.code, domain: 'x' }],
    }),
  );
});

test('Less 与 SCSS 使用本地依赖编译', async () => {
  for (const type of ['less', 'sass'] as const) {
    const prefix = type === 'less' ? '@' : '$';
    const result = await compile(
      `${prefix}color:red; body{color:${prefix}color}`,
      { type },
    );
    assert.match(result.sections[0]!.code, /color:\s*red/);
    await assert.rejects(compile('@import "https://example.com";', { type }));
  }
});
