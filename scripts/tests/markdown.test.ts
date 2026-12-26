import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import { codeFrame, features, hastPlugins, isSafeUrl, mdastPlugins } from '../../src/lib/markdown/index.ts';

const processor = await createSatteriMarkdownProcessor({
  mdastPlugins, hastPlugins, features, syntaxHighlight: false,
} as any);
const render = async (md: string) => (await processor.render(md)).code;

const PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<svg/onload=alert(1)>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<a href="javascript:alert(1)">x</a>',
  '<style>*{display:none}</style>',
  '<!-- 주석 --><b onclick=alert(1)>x</b>',
  '<details open ontoggle=alert(1)>',
];

for (const p of PAYLOADS) {
  test(`페이로드가 텍스트로 나온다: ${p}`, async () => {
    for (const md of [p, `문장 속 ${p} 입니다`, `- 목록 ${p}`, `> ${p}`, `| a |\n|-|\n| ${p} |`, `## 제목 ${p}`,
      `:::callout\n${p}\n:::`, `:::toggle[${p}]\n${p}\n:::`, `**${p}**`]) {
      const html = await render(md);
      assert.doesNotMatch(html, /<(script|img|svg|iframe|style|b|!--)[\s>/!-]/i, md + '\n→ ' + html);
      assert.doesNotMatch(html, /<[^>]*\son\w+=/i, md + '\n→ ' + html);
      assert.doesNotMatch(html, /<[^>]*(href|src)="?javascript/i, md + '\n→ ' + html);
    }
    assert.match(await render(p), /&lt;/);
  });
}

test('위험한 주소는 링크와 이미지에서 제거한다', async () => {
  for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'java&#10;script:alert(1)', '&#1;javascript:alert(1)']) {
    const html = await render(`[글](<${u}>) ![그림](<${u}>)\n\n[참조][r]\n\n[r]: <${u}>`);
    assert.doesNotMatch(html, /(href|src)="[^"]*(script|data):/i, html);
    assert.match(html, /글/);
  }
  assert.ok(isSafeUrl('https://a.b', 'link') && isSafeUrl('/posts/a/', 'link') && isSafeUrl('#x', 'link'));
  assert.ok(isSafeUrl('../../assets/a.png', 'image') && !isSafeUrl('mailto:a@b.c', 'image'));
});

test('콜아웃 속성으로 HTML 속성을 넣을 수 없다', async () => {
  const html = await render(':::callout{icon="<b>" color="red" onclick="alert(1)" style="x"}\n본문\n:::');
  assert.doesNotMatch(html, /onclick|style=|<b>/);
  assert.match(html, /data-color="red"/);
});

test('콜아웃, 중첩 토글, 중첩 목록을 유지한다', async () => {
  const html = await render('::::callout{icon="💡" color="blue_bg"}\n안내 **굵게**\n\n:::toggle[제목 `코드`]\n- 하나\n  - 둘\n    1. 셋\n:::\n::::');
  assert.match(html, /<aside class="callout" data-color="blue">/);
  assert.match(html, /<details class="toggle"><summary>제목 <code>코드<\/code><\/summary>/);
  assert.match(html, /<ul>[\s\S]*<ul>[\s\S]*<ol>[\s\S]*셋/);
});

test('일반 문장의 콜론 표기는 한 글자도 잃지 않는다', async () => {
  for (const s of ['오전 10:30 시작', '주소 host:port 와 a:b[c]{d=e} 끝', '::leaf 문장', 'IPv6 fe80::1 주소', '시간 12:30:45, 비율 3:4']) {
    const text = (await render(s)).replace(/<[^>]+>/g, '').trim();
    assert.equal(text, s);
  }
  assert.match(await render('::leaf[라벨]{a=b}'), /::leaf\[라벨\]\{a=b\}/);
});

test('지원하지 않는 블록은 내용을 남기고 경고한다', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.match(await render(':::mystery\n남아야 할 내용\n:::'), /남아야 할 내용/);
  assert.equal(warn.mock.callCount(), 1);
});

test('수식은 MathML이 되고 셸 변수와 금액은 그대로다', async () => {
  assert.match(await render('값 $$x^2$$ 이다'), /<math[\s\S]*<msup>/);
  assert.match(await render('$$\na < b\n$$'), /<div class="math"><math/);
  assert.match(await render('변수 $HOME 과 $PATH, $5'), /변수 \$HOME 과 \$PATH, \$5/);
  const evil = await render('$$\\href{javascript:alert(1)}{x} \\text{<script>alert(1)</script>}$$');
  assert.doesNotMatch(evil, /href=|<script/i);
});

test('제목은 h2부터 시작하고 간격을 유지한다', async () => {
  assert.match(await render('# 가\n\n## 나'), /<h2[^>]*>가[\s\S]*<h3[^>]*>나/);
  assert.match(await render('### 가\n\n#### 나'), /<h2[^>]*>가[\s\S]*<h3[^>]*>나/);
});

test('한국어 조사 앞 굵은 글씨와 명령어 하이픈', async () => {
  for (const s of ['**"중요"**입니다', '**(괄호)**를', "**'작은따옴표'**가", '**`id=star`**)는']) {
    assert.match(await render(s), /<strong>/, s);
  }
  assert.match(await render('sqlmap --dbs "a"'), /--dbs/);
});

test('코드 블록에 언어와 복사 버튼이 붙고 내용은 글자로 남는다', async () => {
  const highlighted = await createSatteriMarkdownProcessor({
    mdastPlugins, hastPlugins, features, syntaxHighlight: 'shiki',
    shikiConfig: { themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' }, defaultColor: false, transformers: [codeFrame] },
  } as any);
  const html = (await highlighted.render('```php\n<?php echo 1; ?>\n<script>alert(1)</script>\n```\n\n```\n그냥 글자\n```\n\n$$\nx^2\n$$')).code;
  assert.equal(html.match(/<div class="code">/g)?.length, 2);
  assert.match(html, /<div class="code-bar"><span>php<\/span><button type="button" class="copy">복사<\/button><\/div><pre/);
  assert.match(html, /<div class="code-bar"><span><\/span>/);
  assert.match(html, /<div class="math">/);
  assert.doesNotMatch(html, /<script/i);
  const text = html.slice(html.indexOf('<pre'), html.indexOf('</pre>')).replace(/<[^>]+>/g, '').replace(/&#x3C;|&lt;/g, '<').replace(/&gt;/g, '>');
  assert.equal(text, '<?php echo 1; ?>\n<script>alert(1)</script>');
});
