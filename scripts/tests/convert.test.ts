import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import { convert } from '../notion/convert.ts';
import { features, hastPlugins, mdastPlugins } from '../../src/lib/markdown/index.ts';

const processor = await createSatteriMarkdownProcessor({ mdastPlugins, hastPlugins, features, syntaxHighlight: false } as any);
const render = async (notion: string) => (await processor.render(convert(notion).markdown)).code;
const has = (html: string, part: string) => assert.ok(html.includes(part), `없음: ${part}\n---\n${html.slice(0, 3000)}`);

// Notion이 실제로 돌려준 본문을 그대로 저장한 파일
const fixture = fs.readFileSync(new URL('./fixtures/notion-block-test.md', import.meta.url), 'utf8');

test('실제 Notion 글: 코드, 표, 콜아웃, 수식, 토글, 중첩 목록이 유지된다', async () => {
  const html = await render(fixture);
  has(html, `$ip = str_replace("..", ".", $_COOKIE['REMOTE_ADDR']);`);
  has(html, '&lt;callout&gt;코드 속 태그&lt;/callout&gt;');
  has(html, '```bash\necho "안쪽 펜스"\n```');
  has(html, '<td><code>||</code></td>');
  has(html, '<td>a | b</td>');
  has(html, '<th>색이 있는 표</th>');
  has(html, '<td>첫 줄<br>\n둘째 줄</td>');
  has(html, '<td><strong>굵게</strong> <code>x|y</code></td>');
  has(html, 'data-color="yellow"');
  has(html, '<summary>일반 토글 <code>제목</code></summary>');
  has(html, '<details class="toggle"><summary>중첩 토글</summary>');
  has(html, '<summary><h3 id="제목-토글">제목 토글</h3></summary>');
  has(html, '<summary>제목에 [대괄호] 와 a]b</summary>');
  assert.match(html, /둘째\s*<ol>\s*<li>\s*(<p>)?셋째/);
  assert.match(html, /<p>넷째<\/p>\s*<p>항목 안의 문단<\/p>/);
  has(html, 'checked disabled> 끝난 일');
  assert.equal(html.match(/<math/g)?.length, 4);
  assert.match(html, /<blockquote>\s*<p>색이 있는 인용<\/p>\s*<ul>/);
  assert.doesNotMatch(html, /:::(?!callout 처럼)/, '콜아웃이나 토글 문법이 글자로 새지 않는다');
});

test('실제 Notion 글: 기호와 공격 문자열이 글자 그대로 보인다', async () => {
  const html = await render(fixture);
  has(html, '&lt;script&gt;alert(1)&lt;/script&gt; 와 &lt;img src=x onerror=alert(1)&gt;');
  has(html, 'A <code>&lt;/code&gt;</code> B <code>&lt;\\/code&gt;</code> C <code>&lt;\\\\/code&gt;</code>');
  has(html, '<code>C:\\temp\\new</code>');
  has(html, '<code>&amp;lt;b&amp;gt;</code>');
  has(html, '0~9와 48~57, 변수는 $HOME과 $PATH다.');
  has(html, '금액 $5, $10');
  has(html, '배열 a[0][1]');
  has(html, '<p>:::callout 처럼 보이는 글</p>');
  has(html, '<p>- 하이픈으로 시작하는 문단</p>');
  has(html, '**"굵은 글씨"**입니다');
  assert.doesNotMatch(html, /<script|<img[^>]*onerror|<del>[^취]/);
});

test('작성 안내 콜아웃과 Notion 내부 링크는 사이트에 나가지 않는다', () => {
  const { markdown, warnings } = convert(fixture);
  assert.doesNotMatch(markdown, /작성 안내|notion\.com|notion\.so/);
  assert.ok(warnings.some((w) => w.includes('발행되지 않은 Notion 페이지')));
  const slugs = new Map([['44224ed7981581bcb84aef0ef855dadd', 'other']]);
  assert.match(convert(fixture, { postSlugs: slugs }).markdown, /\[시험 페이지 자신\]\(\/posts\/other\/\)/);
});

test('지원하지 않는 블록은 종류를 알리고 버리며, 모르는 태그는 글자로 남긴다', () => {
  for (const [source, word] of [
    ['<unknown url="https://app.notion.com/x" alt="breadcrumb"/>', 'breadcrumb'],
    ['<page url="https://app.notion.com/p/x">\n비밀 초안 제목\n</page>', '하위 페이지'],
    ['<database url="https://app.notion.com/p/x">\n표\n</database>', '데이터베이스'],
    ['<meeting-notes>\n내용\n</meeting-notes>', '회의록'],
    ['<pdf source="https://prod-files-secure.s3.us-west-2.amazonaws.com/a.pdf?X-Amz-Signature=abc" />', 'PDF'],
  ] as const) {
    const { markdown, warnings } = convert(`앞\n\n${source}\n\n뒤`);
    assert.equal(warnings.length, 1, source);
    assert.ok(warnings[0]!.includes(word), warnings[0]);
    assert.doesNotMatch(warnings[0]!, /비밀|Signature/);
    assert.match(markdown, /^앞\n\n뒤$/, source);
  }
  const odd = convert('<new-block a="1">\n내용\n</new-block>');
  assert.match(odd.markdown, /내용/);
  assert.ok(odd.warnings.length > 0);
});

test('사용자 멘션의 이름은 공개하지 않는다', () => {
  const { markdown, warnings } = convert('담당 <mention url="user://abc">홍길동</mention> 확인');
  assert.doesNotMatch(markdown, /홍길동/);
  assert.equal(warnings.length, 1);
});

test('탭, 동기화 블록, 색 있는 할 일도 내용이 남는다', async () => {
  const html = await render([
    '<tabs>\n<tab icon="💻">\nLinux\n\n`ls`\n</tab>\n<tab>\nWindows\n\n`dir`\n</tab>\n</tabs>',
    '<synced-block url="https://app.notion.com/x">\n함께 쓰는 문단\n</synced-block>',
    '<todo checked="true" color="green">\n색 있는 할 일\n</todo>',
    '<p color="gray_bg">\n색 있는 문단\n\n- 하위\n</p>',
  ].join('\n\n'));
  has(html, '<summary>Linux</summary>');
  has(html, '<summary>Windows</summary>');
  has(html, '<p>함께 쓰는 문단</p>');
  assert.match(html, /checked disabled>\s*색 있는 할 일/);
  assert.match(html, /<p>색 있는 문단<\/p>\s*<ul>/);
});

test('깊이 중첩된 토글, 콜아웃, 목록이 서로를 닫지 않는다', async () => {
  const html = await render(
    '<toggle>\nA\n\n<callout icon="⚠️" color="red_bg">\n경고\n\n<toggle>\nB\n\n- 하나\n  - 둘\n    ```bash\n    echo ":::"\n    ```\n</toggle>\n</callout>\n\nA의 끝\n</toggle>\n\n바깥',
  );
  assert.match(html, /<summary>A<\/summary><aside[\s\S]*<summary>B<\/summary>[\s\S]*echo ":::"[\s\S]*<\/details><\/div><\/aside><p>A의 끝<\/p><\/details>\s*<p>바깥<\/p>/);
});

test('닫히지 않은 태그가 있어도 멈추거나 내용이 사라지지 않는다', () => {
  for (const source of ['<callout icon="💡">\n내용', '<code>내용', '<b>내용', '```\n내용', '$$\n내용', '[내용](http://a', '<toggle>\n내용\n</callout>']) {
    assert.match(convert(source).markdown, /내용/, source);
  }
});

test('백슬래시로 끝나는 코드가 뒤 문장을 삼키지 않는다', async () => {
  const html = await render('경로 <code>C:\\</code> 와 <b>굵게 <code>D:\\</code></b> 뒤');
  has(html, '경로 <code>C:\\</code> 와 <strong>굵게 <code>D:\\</code></strong> 뒤');
});
