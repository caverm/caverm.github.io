import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseQuery, search, splitMatches, toPlainText, type SearchEntry } from '../../src/lib/search.ts';

const entry = (title: string, text: string, extra: Partial<SearchEntry> = {}): SearchEntry =>
  ({ url: `/posts/${title}/`, title, summary: '요약', category: 'CTF 풀이', date: '2026-01-01', tags: [], sample: false, text, ...extra });
const posts = [
  entry('쿠키 변조', '입력값 필터를 우회한다. SQL Injection은 다루지 않는다.'),
  entry('필터 우회', '싱글 쿼트가 잘려 나간다.', { date: '2025-01-01', tags: ['SQLi'] }),
  entry('동향', '작년의 보안 사고를 모았다.', { category: '보안 사고 동향' }),
];
const titles = (q: string) => search(posts, q).map((h) => h.entry.title);

test('한국어: 조사가 붙거나 낱말 중간이어도 찾는다', () => {
  assert.deepEqual(titles('필터'), ['필터 우회', '쿠키 변조']);
  assert.deepEqual(titles('쿼트'), ['필터 우회']);
  assert.deepEqual(titles('력값'), ['쿠키 변조']);
});
test('대소문자, 자모가 풀린 글자(NFD), 띄어쓰기 차이를 무시한다', () => {
  assert.deepEqual(titles('sql injection'), ['쿠키 변조']);
  assert.deepEqual(titles('쿠키'.normalize('NFD')), ['쿠키 변조']);
  assert.deepEqual(titles('보안사고'), ['동향']);
});
test('여러 낱말은 모두 들어 있어야 한다', () => {
  assert.deepEqual(titles('필터 쿼트'), ['필터 우회']);
  assert.deepEqual(titles('필터 없는말'), []);
});
test('빈 검색어와 덜 친 글자', () => {
  assert.deepEqual(titles('   '), []);
  assert.deepEqual(parseQuery('필ㅌ'), ['필']);
  assert.deepEqual(parseQuery('ㅎ'), ['ㅎ']);
});
test('특수문자가 정규식으로 해석되지 않는다', () => {
  assert.deepEqual(titles('.*'), []);
  assert.deepEqual(splitMatches("a' or (1=1)--", ['(1=1)']), [
    { text: "a' or ", match: false }, { text: '(1=1)', match: true }, { text: '--', match: false }]);
});
test('본문 HTML에서 글자만 남고 공격 코드는 글자 그대로다', () => {
  assert.equal(toPlainText('<div class="code"><div class="code-bar"><span>html</span><button type="button" class="copy">복사</button></div><pre><code><span>&#x3C;script></span><span>alert(1)</span></code></pre></div><p title="a > b">문장 &amp; <strong>강조</strong>는 &#39;끝&#39;</p>'),
    "<script>alert(1) 문장 & 강조는 '끝'");
});
