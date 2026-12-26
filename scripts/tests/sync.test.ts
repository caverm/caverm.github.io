import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import sharp from 'sharp';
import { createNotionApi, explain } from '../notion/client.ts';
import { download, prepareImage, sniff } from '../notion/images.ts';
import { sync } from '../notion/sync.ts';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const raw = (n: number) => id(n).replace(/-/g, '');
const rich = (t: string) => ({ type: 'rich_text', rich_text: t ? [{ plain_text: t }] : [] });
const pick = (name?: string) => ({ type: 'select', select: name ? { name } : null });

interface Fake { n: number; slug: string; status?: string; title?: string; markdown?: string; props?: Record<string, unknown>; in_trash?: boolean }
const multi = (...names: string[]) => ({ type: 'multi_select', multi_select: names.map((name) => ({ name })) });
const date = (start?: string) => ({ type: 'date', date: start ? { start } : null });
/** 실제 Notion처럼 비어 있는 속성도 모두 들어 있다. */
const BLANK = {
  '대표 이미지': { type: 'files', files: [] }, 대회명: rich(''), 분야: pick(), 난이도: pick(), '사용 도구': multi(), 출처: rich(''),
  '원문 링크': { type: 'url', url: null }, '원문 날짜': date(), '사고 시기': date(), 업종: pick(), '공격 유형': multi(), '관련 CVE': rich(''),
  기준명: pick(), 조항: rich(''), '기준 시행일': date(),
};
const page = (p: Fake) => ({
  object: 'page', id: id(p.n), in_trash: p.in_trash ?? false, is_archived: false,
  properties: {
    ...BLANK,
    제목: { type: 'title', title: [{ plain_text: p.title ?? `글 ${p.n}` }] },
    slug: rich(p.slug), 상태: { type: 'status', status: { name: p.status ?? '발행' } }, 카테고리: pick('CTF 풀이'),
    작성일: { type: 'date', date: { start: '2026-12-01' } }, 요약: rich('요약'), 태그: { type: 'multi_select', multi_select: [{ name: 'xss' }] },
    ...p.props,
  },
});
const schema = {
  properties: {
    제목: { type: 'title', title: {} }, slug: { type: 'rich_text', rich_text: {} }, 카테고리: { type: 'select', select: { options: [] } },
    작성일: { type: 'date', date: {} }, 요약: { type: 'rich_text', rich_text: {} },
    상태: { type: 'status', status: { options: [{ name: '초안' }, { name: '발행' }, { name: '내림' }] } },
    태그: { type: 'multi_select', multi_select: { options: [] } },
    ...Object.fromEntries(Object.entries(BLANK).map(([name, { type }]) => [name, { type, [type]: {} }])),
  } as Record<string, any>,
};

/** 실제 공식 SDK에 가짜 네트워크를 끼운 작은 Notion */
function world(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'notion-sync-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const posts = path.join(root, 'src/content/posts');
  fs.mkdirSync(posts, { recursive: true });
  fs.writeFileSync(path.join(posts, 'legacy.md'), '---\ntitle: 예전 글\n---\n\n본문\n');
  const state = {
    pages: [] as Fake[], schema, pageSize: 100, logs: [] as string[], requests: [] as { url: string; headers: any; body: any }[],
    images: {} as Record<string, () => Response>,
    /** 요청을 가로채 장애를 흉내 낸다. */
    intercept: undefined as undefined | ((url: string) => Response | undefined),
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const error = (status: number, code: string) => json({ object: 'error', status, code, message: 'secret-detail' }, status);
  const fakeFetch = (async (input: any, init: any) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(init.body) : undefined;
    state.requests.push({ url, headers: init?.headers, body });
    const hit = state.intercept?.(url);
    if (hit) return hit;
    if (url.includes('/query')) {
      // 2026-12-01부터 목록에는 요청한 속성만 온다. 요청이 없으면 제목만, DB에 없는 이름이면 오류다.
      const wanted = new URL(url).searchParams.getAll('filter_properties');
      if (wanted.some((name) => !(name in state.schema.properties))) return error(400, 'validation_error');
      const all = state.pages.filter((p) => (p.status ?? '발행') === body.filter.status.equals && !p.in_trash).map(page)
        .map((p) => ({ ...p, properties: Object.fromEntries(Object.entries(p.properties).filter(([name]) => (wanted.length ? wanted : ['제목']).includes(name))) }));
      const from = Number(body.start_cursor ?? 0);
      const more = from + state.pageSize < all.length;
      return json({ object: 'list', results: all.slice(from, from + state.pageSize), has_more: more, next_cursor: more ? String(from + state.pageSize) : null });
    }
    if (url.includes('/data_sources/')) return json(state.schema);
    const found = state.pages.find((p) => url.replace(/-/g, '').includes(raw(p.n)));
    if (!found) return error(404, 'object_not_found');
    if (url.includes('/markdown')) return json({ object: 'page_markdown', id: id(found.n), markdown: found.markdown ?? `본문 ${found.n}`, truncated: false, unknown_block_ids: [] });
    return json(page(found));
  }) as typeof fetch;
  const run = (extra = {}) => sync({
    api: createNotionApi({ token: 'ntn_TESTTOKEN', dataSourceId: id(999), fetch: fakeFetch, retryDelayMs: 1 }),
    root, retryDelayMs: 1,
    fetchImage: (async (url: any) => state.images[String(url)]?.() ?? new Response('', { status: 404 })) as typeof fetch,
    log: { info: (m) => state.logs.push(m), warn: (m) => state.logs.push(m), error: (m) => state.logs.push(m) },
    ...extra,
  });
  const files = () => fs.readdirSync(posts).sort();
  const text = (slug: string) => fs.readFileSync(path.join(posts, `${slug}.md`), 'utf8');
  return { state, run, files, text, root, json, error };
}

test('발행 글만 가져오고 초안은 요청도, 저장도, 기록도 하지 않는다', async (t) => {
  const w = world(t);
  w.state.pages = [{ n: 1, slug: 'one' }, { n: 2, slug: 'secret-draft', title: '비밀 초안', status: '초안' }];
  const r = await w.run();
  assert.deepEqual(r.written, ['one']);
  assert.deepEqual(w.files(), ['legacy.md', 'one.md']);
  assert.ok(!w.state.requests.some((q) => q.url.replace(/-/g, '').includes(raw(2))));
  assert.doesNotMatch(w.state.logs.join(), /비밀|secret-draft/);
  const query = w.state.requests.find((q) => q.url.includes('/query'))!;
  assert.deepEqual(query.body.filter, { property: '상태', status: { equals: '발행' } });
  assert.equal(new Headers(query.headers).get('notion-version'), '2026-12-01');
  assert.match(w.state.requests.find((q) => q.url.includes('/markdown'))!.url, /markdown_version=v2/);
});

test('바뀐 것이 없으면 파일도 바뀌지 않고, 글이 여러 쪽이어도 모두 가져온다', async (t) => {
  const w = world(t);
  w.state.pageSize = 2;
  w.state.pages = [1, 2, 3, 4, 5].map((n) => ({ n, slug: `p${n}` }));
  assert.equal((await w.run()).written.length, 5);
  const again = await w.run();
  assert.equal(again.written.length, 0);
  assert.equal(again.unchanged.length, 5);
});

test('내림, 초안으로 되돌림, 휴지통은 글과 이미지를 지운다', async (t) => {
  const w = world(t);
  w.state.pages = [1, 2, 3, 4].map((n) => ({ n, slug: `p${n}` }));
  await w.run();
  const dir = path.join(w.root, 'src/assets/posts/p1');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'a.png'), 'x');
  w.state.pages[0]!.status = '내림';
  w.state.pages[1]!.status = '초안';
  w.state.pages[2]!.in_trash = true;
  assert.deepEqual((await w.run()).removed.sort(), ['p1', 'p2', 'p3']);
  assert.deepEqual(w.files(), ['legacy.md', 'p4.md']);
  assert.ok(!fs.existsSync(dir));
});

test('삭제 보호: 장애나 빈 응답으로는 어떤 글도 지워지지 않는다', async (t) => {
  const w = world(t);
  w.state.pages = [1, 2].map((n) => ({ n, slug: `p${n}` }));
  await w.run();
  const before = w.files();
  const empty = () => w.json({ object: 'list', results: [], has_more: false, next_cursor: null });
  const cases: [string, (url: string) => Response | undefined, boolean][] = [
    ['토큰 만료', () => w.error(401, 'unauthorized'), true],
    ['서버 오류', () => w.error(500, 'internal_server_error'), true],
    ['요청 한도', () => w.error(429, 'rate_limited'), true],
    ['DB 연결 해제', () => w.error(404, 'object_not_found'), true],
    ['JSON이 아닌 응답', () => new Response('<html>', { status: 200 }), true],
    ['빈 객체', () => w.json({}), true],
    ['목록만 오류', (u) => (u.includes('/query') ? w.error(503, 'service_unavailable') : undefined), true],
    ['불완전한 목록', (u) => (u.includes('/query') ? w.json({ object: 'list', results: [], has_more: false, next_cursor: null, request_status: { type: 'incomplete' } }) : undefined), true],
    ['빈 목록인데 글은 발행 상태', (u) => (u.includes('/query') ? empty() : undefined), false],
    ['빈 목록에 개별 조회 404', (u) => (u.includes('/query') ? empty() : u.includes('/pages/') ? w.error(404, 'object_not_found') : undefined), false],
    ['빈 목록에 개별 조회 500', (u) => (u.includes('/query') ? empty() : u.includes('/pages/') ? w.error(500, 'internal_server_error') : undefined), false],
    ['빈 목록에 속성 없는 글', (u) => (u.includes('/query') ? empty() : u.includes('/pages/') ? w.json({ object: 'page', id: id(1), properties: {} }) : undefined), false],
    ['본문이 빈 응답', (u) => (u.includes('/markdown') ? w.json({ markdown: '', truncated: false, unknown_block_ids: [] }) : undefined), false],
    ['본문만 오류', (u) => (u.includes('/markdown') ? w.error(500, 'internal_server_error') : undefined), false],
  ];
  for (const [name, intercept, stops] of cases) {
    w.state.intercept = intercept;
    if (stops) await assert.rejects(w.run(), name);
    else assert.deepEqual((await w.run()).removed, [], name);
    assert.deepEqual(w.files(), before, name);
    assert.match(w.text('p1'), /본문 1/, name);
  }
});

test('삭제 보호: 상태 이름이나 필수 속성을 바꾸면 멈춘다', async (t) => {
  const w = world(t);
  w.state.pages = [{ n: 1, slug: 'p1' }];
  await w.run();
  const renamed = structuredClone(schema);
  renamed.properties['상태'].status.options[1].name = '공개';
  w.state.schema = renamed;
  await assert.rejects(w.run(), /발행/);
  const { slug: _, ...rest } = schema.properties;
  w.state.schema = { properties: rest };
  await assert.rejects(w.run(), /slug/);
  assert.deepEqual(w.files(), ['legacy.md', 'p1.md']);
});

test('삭제 보호: 한꺼번에 많이 지우려 하면 멈추고, 허용했을 때만 지운다', async (t) => {
  const w = world(t);
  w.state.pages = [1, 2, 3, 4, 5].map((n) => ({ n, slug: `p${n}` }));
  await w.run();
  w.state.pages.slice(0, 4).forEach((p) => (p.status = '내림'));
  const blocked = await w.run();
  assert.deepEqual([blocked.removed.length, blocked.failed.length, w.files().length], [0, 1, 6]);
  assert.equal((await w.run({ allowMassDelete: true })).removed.length, 4);
  assert.deepEqual(w.files(), ['legacy.md', 'p5.md']);
});

test('slug: 제목을 바꿔도 주소가 같고, 겹치거나 위험한 slug는 막는다', async (t) => {
  const w = world(t);
  w.state.pages = [{ n: 1, slug: 'one', title: '처음 제목' }];
  await w.run();
  w.state.pages[0]!.title = '바꾼 "제목": # {x}';
  w.state.pages.push(
    { n: 2, slug: 'one' }, { n: 3, slug: 'legacy' }, { n: 4, slug: '../../evil' }, { n: 5, slug: 'Upper' },
    { n: 6, slug: 'dup' }, { n: 7, slug: 'dup' }, { n: 8, slug: '' },
  );
  const r = await w.run();
  assert.deepEqual(r.written, ['one']);
  assert.equal(r.failed.length, 7);
  assert.deepEqual(w.files(), ['legacy.md', 'one.md']);
  assert.match(w.text('one'), /title: "바꾼 \\"제목\\": # \{x\}"/);
  assert.match(w.text('legacy'), /예전 글/);
  w.state.pages = [{ n: 1, slug: 'renamed' }];
  await w.run();
  assert.deepEqual(w.files(), ['legacy.md', 'renamed.md']);
  assert.match(w.state.logs.join('\n'), /주소가 \/posts\/one\/에서 바뀌었습니다/);
});

test('이미지: 저장소에 저장하고 메타데이터를 지우며, 주소와 토큰은 어디에도 남지 않는다', async (t) => {
  const w = world(t);
  const url = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/x/a.jpg?X-Amz-Signature=SIGSECRET&X-Amz-Expires=3600';
  const photo = await sharp({ create: { width: 3000, height: 20, channels: 3, background: '#c33' } })
    .jpeg().withExif({ IFD0: { Copyright: 'GPS-HOME' } }).toBuffer();
  assert.ok(photo.includes('GPS-HOME'));
  w.state.images[url] = () => new Response(new Uint8Array(photo));
  w.state.images['https://example.com/x.svg'] = () => new Response('<svg onload="alert(1)"/>');
  w.state.pages = [{ n: 1, slug: 'pic', markdown: `![그림 \\[1\\]](${url})\n\n![벡터](https://example.com/x.svg)`, props: { '대표 이미지': { type: 'files', files: [{ type: 'file', file: { url } }] } } }];
  const r = await w.run();
  assert.deepEqual(r.failed, []);
  const dir = path.join(w.root, 'src/assets/posts/pic');
  const [name, ...others] = fs.readdirSync(dir);
  assert.equal(others.length, 0);
  const saved = fs.readFileSync(path.join(dir, name!));
  assert.ok(!saved.includes('GPS-HOME'));
  assert.equal((await sharp(saved).metadata()).width, 2400);
  const md = w.text('pic');
  assert.ok(md.includes(`![그림 \\[1\\]](../../assets/posts/pic/${name})`));
  assert.ok(md.includes(`cover: "../../assets/posts/pic/${name}"`));
  assert.doesNotMatch(md + w.state.logs.join(), /SIGSECRET|amazonaws|ntn_|notion-image/);
  assert.match(w.state.logs.join(), /지원하지 않는 이미지 형식/);
  assert.equal((await w.run()).unchanged.length, 1);

  // 이미지를 못 받으면 글 전체를 이전 상태로 둔다.
  delete w.state.images[url];
  w.state.pages[0]!.markdown = `고친 본문\n\n![그림](${url})`;
  assert.deepEqual((await w.run()).failed, ['pic']);
  assert.equal(w.text('pic'), md);
  assert.doesNotMatch(w.state.logs.join(), /SIGSECRET/);

  // 글에서 뺀 이미지는 저장소에서도 지운다.
  w.state.pages[0]!.markdown = '그림 없음';
  w.state.pages[0]!.props = {};
  await w.run();
  assert.equal(fs.readdirSync(dir).length, 0);
});

test('이미지: 크기 제한과 재시도, 형식 검사', async () => {
  let calls = 0;
  const flaky = (async () => (++calls < 3 ? new Response('', { status: 503 }) : new Response('ok'))) as typeof fetch;
  assert.equal(Buffer.from(await download('https://x/', flaky, 1)).toString(), 'ok');
  const huge = (async () => new Response(new Uint8Array(21 * 1024 * 1024))) as typeof fetch;
  await assert.rejects(download('https://x/', huge, 1), /20MB/);
  assert.equal(sniff(Buffer.from('<svg/>')), undefined);
  await assert.rejects(prepareImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), () => false), /손상/);
});

test('긴 글: 비어 온 부분을 제자리에 채우고 권한 없는 블록은 알린다', async (t) => {
  const w = world(t);
  w.state.pages = [{ n: 1, slug: 'long' }];
  w.state.intercept = (url) => {
    const key = url.replace(/-/g, '');
    if (!url.includes('/markdown')) return;
    if (key.includes(raw(1))) return w.json({ markdown: `처음\n\n<unknown url="https://app.notion.com/p/x#${raw(50)}" alt="p"/>\n\n<unknown url="https://app.notion.com/p/x#${raw(51)}" alt="p"/>\n\n끝`, truncated: true, unknown_block_ids: [id(50), id(51)] });
    if (key.includes(raw(50))) return w.json({ markdown: '가운데', truncated: false, unknown_block_ids: [] });
    return;
  };
  await w.run();
  assert.match(w.text('long'), /처음\n\n가운데\n\n끝/);
  assert.match(w.state.logs.join(), /읽기 권한이 없는 블록/);
});

test('속성: 카테고리에 맞는 것만 옮기고 틀린 값은 알린다', async (t) => {
  const w = world(t);
  w.state.pages = [{
    n: 1, slug: 'incident', props: {
      카테고리: pick('보안 사고 동향'), 대회명: rich('다른 카테고리 값'), 업종: pick('금융'),
      '사고 시기': { type: 'date', date: { start: '2026-01-01T09:00:00.000+09:00' } },
      '관련 CVE': rich('cve-2021-44228, CVE-틀림'), '공격 유형': { type: 'multi_select', multi_select: [{ name: '피싱' }] },
    },
  }];
  await w.run();
  const md = w.text('incident');
  assert.match(md, /category: "incident"/);
  assert.match(md, /incidentDate: 2026-01-01\n/);
  assert.match(md, /cves: \["CVE-2021-44228"\]/);
  assert.doesNotMatch(md, /contest/);
  assert.match(w.state.logs.join(), /형식이 틀린/);
});

test('오류 안내에 Notion 응답 원문이 들어가지 않는다', () => {
  assert.match(explain({ code: 'unauthorized', message: 'secret-detail' }), /만료/);
  assert.doesNotMatch(explain({ code: 'x', message: 'secret-detail' }), /secret-detail/);
});

test('목록에 필요한 속성을 이름으로 요청하고, DB에 없는 선택 속성은 요청하지 않는다', async (t) => {
  const w = world(t);
  const { 난이도: _, ...rest } = schema.properties;
  w.state.schema = { properties: { ...rest, '내가 만든 속성': { type: 'checkbox', checkbox: {} } } };
  w.state.pages = [{ n: 1, slug: 'one', props: { 대회명: rich('연습 대회') } }];
  const r = await w.run();
  assert.deepEqual([r.written, r.failed], [['one'], []]);
  assert.match(w.text('one'), /contest: "?연습 대회/);
  const asked = new URL(w.state.requests.find((q) => q.url.includes('/query'))!.url).searchParams.getAll('filter_properties');
  for (const name of ['제목', 'slug', '상태', '카테고리', '작성일', '요약', '태그', '대표 이미지', '대회명']) assert.ok(asked.includes(name), name);
  assert.ok(!asked.includes('난이도') && !asked.includes('내가 만든 속성'));
  assert.match(w.state.logs.join('\n'), /건너뛴 선택 속성: 난이도/);
});

test('요청한 속성이 오지 않으면 비었다고 하지 않고 멈추며, 기존 글은 그대로다', async (t) => {
  const w = world(t);
  w.state.pages = [{ n: 1, slug: 'one' }];
  await w.run();
  const before = w.text('one');
  w.state.intercept = (url) => (url.includes('/query')
    ? w.json({ object: 'list', results: [{ ...page(w.state.pages[0]!), properties: { 제목: page(w.state.pages[0]!).properties.제목 } }], has_more: false, next_cursor: null })
    : undefined);
  await assert.rejects(w.run(), /요청한 속성을 보내지 않았습니다: slug/);
  assert.equal(w.text('one'), before);
});
