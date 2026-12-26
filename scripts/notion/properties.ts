import type { NotionPage } from './types.ts';
import { SyncError, normalizeId } from './types.ts';

type Frontmatter = Record<string, string | string[] | undefined>;
export interface PostMeta {
  notionId: string;
  slug: string;
  frontmatter: Frontmatter;
  coverUrl?: string;
  warnings: string[];
}

export const CATEGORIES: Record<string, string> = {
  'CTF 풀이': 'ctf',
  '보안 뉴스 후기': 'news',
  '보안 사고 동향': 'incident',
  '컴플라이언스 공부': 'compliance',
};

/** 사이트 속성 ← Notion 속성. 카테고리마다 보여 줄 것만 옮긴다. */
const FIELDS: Record<string, Record<string, string>> = {
  ctf: { contest: '대회명', field: '분야', difficulty: '난이도', tools: '사용 도구' },
  news: { source: '출처', sourceUrl: '원문 링크', sourceDate: '원문 날짜' },
  incident: { incidentDate: '사고 시기', industry: '업종', attackTypes: '공격 유형', cves: '관련 CVE' },
  compliance: { standard: '기준명', clause: '조항', effectiveDate: '기준 시행일' },
};

const TYPES: Record<string, string[]> = {
  제목: ['title'], slug: ['rich_text'], 상태: ['status', 'select'], 카테고리: ['select'], 작성일: ['date'], 요약: ['rich_text'],
};
const OPTIONAL_TYPES: Record<string, string[]> = {
  태그: ['multi_select'], '대표 이미지': ['files'], 대회명: ['rich_text', 'select'], 분야: ['select'], 난이도: ['select'],
  '사용 도구': ['multi_select'], 출처: ['rich_text', 'select'], '원문 링크': ['url'], '원문 날짜': ['date'], '사고 시기': ['date'],
  업종: ['select'], '공격 유형': ['multi_select'], '관련 CVE': ['rich_text'], 기준명: ['select'], 조항: ['rich_text'],
  '기준 시행일': ['date'],
};
const CTF_FIELDS = ['web', 'pwn', 'rev', 'crypto', 'forensics', 'misc'];

/** DB 속성 이름이나 상태 이름을 바꾸면 여기서 멈춘다. 글이 잘못 지워지는 일을 막는 첫 단계다. */
export function checkSchema(schema: Record<string, { type: string; options: string[] }>): { statusType: 'status' | 'select'; usable: string[]; warnings: string[] } {
  const problems = Object.entries(TYPES)
    .filter(([name, types]) => !types.includes(schema[name]?.type ?? ''))
    .map(([name]) => name);
  if (problems.length) {
    throw new SyncError(`Notion DB의 필수 속성이 없거나 종류가 바뀌었습니다: ${problems.join(', ')}. 이름과 종류를 되돌려 주세요.`);
  }
  const missing = ['초안', '발행', '내림'].filter((o) => !schema['상태']!.options.includes(o));
  if (missing.length) throw new SyncError(`상태 속성에 선택지가 없습니다: ${missing.join(', ')}. 이름을 되돌려 주세요.`);
  const skipped = Object.entries(OPTIONAL_TYPES).filter(([name, types]) => !types.includes(schema[name]?.type ?? '')).map(([name]) => name);
  const warnings = skipped.length ? [`없거나 종류가 바뀌어 건너뛴 선택 속성: ${skipped.join(', ')}`] : [];
  // DB에 없는 이름을 요청하면 Notion이 오류를 내므로 쓸 수 있는 속성만 고른다.
  const usable = [...Object.keys(TYPES), ...Object.keys(OPTIONAL_TYPES)].filter((name) => !skipped.includes(name));
  return { statusType: schema['상태']!.type as 'status' | 'select', usable, warnings };
}

/** 어떤 종류든 글자 하나 또는 목록으로 읽는다. */
function read(page: NotionPage, name: string): string | string[] {
  const p = page.properties[name];
  switch (p?.type) {
    case 'title':
    case 'rich_text': return (p[p.type] ?? []).map((t: any) => t.plain_text ?? '').join('').replace(/\s+/g, ' ').trim();
    case 'select':
    case 'status': return p[p.type]?.name ?? '';
    case 'multi_select': return (p.multi_select ?? []).map((o: any) => o.name);
    case 'date': return (p.date?.start ?? '').slice(0, 10);
    case 'url': return p.url?.trim() ?? '';
    default: return '';
  }
}

export const readStatus = (page: NotionPage): string => {
  const value = page.properties?.['상태'] ? read(page, '상태') : '';
  return typeof value === 'string' ? value : '';
};

export const isSlug = (slug: string) => slug.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);

export function readMeta(page: NotionPage): PostMeta {
  const text = (name: string) => read(page, name) as string;
  const title = text('제목');
  const slug = text('slug');
  const category = CATEGORIES[text('카테고리')];
  const missing = ['제목', 'slug', '카테고리', '작성일', '요약'].filter((name) => !text(name));
  if (missing.length) throw new SyncError(`필수 속성이 비어 있습니다: ${missing.join(', ')}`);
  if (!isSlug(slug)) throw new SyncError(`slug "${slug}"를 쓸 수 없습니다. 영문 소문자, 숫자, 하이픈만 쓰세요. 예: my-first-post`);
  if (!category) throw new SyncError(`카테고리 "${text('카테고리')}"는 사이트에 없습니다.`);

  const warnings: string[] = [];
  const frontmatter: Frontmatter = {
    title, summary: text('요약'), category, date: text('작성일'), tags: read(page, '태그') as string[],
  };
  const empty: string[] = [];
  for (const [key, name] of Object.entries(FIELDS[category]!)) {
    let value = read(page, name);
    if (key === 'cves') {
      const all = (value as string).split(/[\s,;]+/).filter(Boolean).map((c) => c.toUpperCase());
      const valid = [...new Set(all.filter((c) => /^CVE-\d{4}-\d{4,}$/.test(c)))];
      if (valid.length < new Set(all).size) warnings.push('관련 CVE에 형식이 틀린 값이 있어 뺐습니다. 예: CVE-2021-44228');
      frontmatter[key] = valid;
      continue; // CVE는 없는 사고가 많아 비어 있어도 알리지 않는다.
    }
    if (key === 'sourceUrl' && value && !/^https?:\/\/[^\s/]+/i.test(value as string)) {
      warnings.push('원문 링크가 http 주소가 아니라 뺐습니다.');
      value = '';
    }
    if (key === 'field' && value && !CTF_FIELDS.includes(value as string)) {
      warnings.push(`분야 "${value}"는 사이트에 없는 값이라 뺐습니다.`);
      value = '';
    }
    if (value.length) frontmatter[key] = value;
    else empty.push(name);
  }
  if (empty.length) warnings.push(`비어 있는 속성: ${empty.join(', ')}`);

  const file = page.properties['대표 이미지']?.files?.[0];
  const coverUrl = file?.file?.url ?? file?.external?.url;
  return { notionId: normalizeId(page.id), slug, frontmatter, warnings, ...(coverUrl && { coverUrl }) };
}

/** 글자는 JSON 형식으로 써서 따옴표나 줄바꿈이 다른 속성으로 새지 않게 한다. */
export function toFrontmatter(meta: PostMeta, cover?: string): string {
  const lines = Object.entries({ ...meta.frontmatter, cover, notionId: meta.notionId })
    .filter(([, v]) => v !== undefined && v.length > 0)
    .map(([k, v]) => `${k}: ${/^(date|.*Date)$/.test(k) ? v : Array.isArray(v) ? `[${v.map((s) => JSON.stringify(s)).join(', ')}]` : JSON.stringify(v)}`);
  return `---\n${lines.join('\n')}\n---\n`;
}
