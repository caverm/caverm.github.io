/** 사이트 안 검색. 빌드할 때 만든 목록(/search.json)에서 글자 일부만 맞아도 찾는다. */
export interface SearchEntry {
  url: string; title: string; summary: string; category: string; date: string; tags: string[]; sample: boolean; text: string;
}
export interface SearchHit { entry: SearchEntry; excerpt: string }

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };

/** 렌더링된 글 HTML에서 글자만 뽑는다. */
export function toPlainText(html: string): string {
  return html
    .replace(/<div class="code-bar">[\s\S]*?<\/div>/g, ' ')
    // 문장 속 태그는 붙이고, 나머지 태그 자리에는 공백을 넣어 낱말이 붙지 않게 한다.
    .replace(/<\/?(?:a|b|code|del|em|i|span|strong|sub|sup)(?:\s(?:"[^"]*"|'[^']*'|[^'">])*)?>/gi, '')
    .replace(/<(?:"[^"]*"|'[^']*'|[^'">])*>/g, ' ')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
      hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITIES[name] ?? all)
    .replace(/\s+/g, ' ').trim();
}

const fold = (s: string) => s.normalize('NFC').toLowerCase();

/** 빈칸으로 나눈 검색어. 아직 덜 친 글자(끝의 낱자)는 뺀다. */
export function parseQuery(query: string): string[] {
  return [...new Set(fold(query).trim().split(/\s+/).map((t) => t.replace(/(?<=.)[ㄱ-ㅎㅏ-ㅣ]$/, '')).filter(Boolean))];
}

/** 모든 검색어가 들어 있는 글을 찾는다. 제목, 태그, 요약, 본문 순으로 앞에 둔다. */
export function search(entries: SearchEntry[], query: string): SearchHit[] {
  const terms = parseQuery(query);
  if (!terms.length) return [];
  const hits: (SearchHit & { score: number })[] = [];
  for (const entry of entries) {
    const title = fold(entry.title), tags = fold([entry.category, ...entry.tags].join('\n')), summary = fold(entry.summary), text = fold(entry.text);
    // "보안사고"로 "보안 사고"도 찾는다.
    const joined = `${title}\n${summary}\n${text}`.replace(/ /g, '');
    let score = 0;
    const all = terms.every((t) => {
      const points = (title.includes(t) ? 8 : 0) + (tags.includes(t) ? 4 : 0) + (summary.includes(t) ? 2 : 0) + (text.includes(t) ? 1 : 0)
        || (t.length > 2 && joined.includes(t) ? 0.5 : 0);
      score += points;
      return points > 0;
    });
    if (all) hits.push({ entry, excerpt: excerpt(entry, terms), score });
  }
  return hits.sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date));
}

function excerpt({ summary, text }: SearchEntry, terms: string[]): string {
  if (terms.every((t) => fold(summary).includes(t))) return summary;
  const plain = text.normalize('NFC');
  const at = terms.map((t) => plain.toLowerCase().indexOf(t)).filter((i) => i >= 0);
  if (!at.length) return summary;
  const start = Math.max(0, Math.min(...at) - 40);
  const end = Math.min(plain.length, start + 160);
  return `${start ? '…' : ''}${plain.slice(start, end).trim()}${end < plain.length ? '…' : ''}`;
}

/** 검색어와 맞는 부분을 나눈다. 화면에는 글자로만 넣는다. */
export function splitMatches(value: string, terms: string[]): { text: string; match: boolean }[] {
  if (!terms.length) return [{ text: value, match: false }];
  const escaped = [...terms].sort((a, b) => b.length - a.length).map((t) => t.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'));
  return value.normalize('NFC').split(new RegExp(`(${escaped.join('|')})`, 'i')).flatMap((text, i) => (text ? [{ text, match: i % 2 === 1 }] : []));
}
