import { parseQuery, search, splitMatches, type SearchEntry, type SearchHit } from '../lib/search.ts';

const form = document.querySelector<HTMLFormElement>('form.search')!;
const input = form.querySelector('input')!;
const note = document.querySelector('#result-note')!;
const list = document.querySelector('#results')!;
const announce = document.querySelector('#status')!;

let entries: Promise<SearchEntry[]> | undefined;
const load = () => (entries ??= fetch('/search.json').then((r) => {
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<SearchEntry[]>;
}).catch((e) => { entries = undefined; throw e; }));

/** 글 내용에는 공격 코드가 들어 있으므로 HTML로 넣지 않고 항상 글자로 넣는다. */
function marked(tag: 'a' | 'p', value: string, terms: string[]): HTMLElement {
  const el = document.createElement(tag);
  for (const part of splitMatches(value, terms)) {
    if (!part.match) { el.append(part.text); continue; }
    const mark = document.createElement('mark');
    mark.textContent = part.text;
    el.append(mark);
  }
  return el;
}

function row({ entry, excerpt }: SearchHit, terms: string[]): HTMLElement {
  const li = document.createElement('li');
  const h = document.createElement('h2');
  const a = marked('a', entry.title, terms) as HTMLAnchorElement;
  a.href = entry.url;
  h.append(a);
  if (entry.sample) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = '예시';
    h.append(' ', badge);
  }
  const dots = document.createElement('i');
  dots.ariaHidden = 'true';
  const time = document.createElement('time');
  time.dateTime = entry.date;
  time.textContent = `${entry.date.replaceAll('-', '. ')}.`;
  li.append(h, dots, time, marked('p', excerpt, terms));
  return li;
}

let turn = 0;
async function run() {
  const mine = ++turn;
  const query = input.value.trim();
  history.replaceState(null, '', query ? `?q=${encodeURIComponent(query)}` : location.pathname);
  const terms = parseQuery(query);
  let message = '';
  let hits: SearchHit[] = [];
  if (terms.length) {
    try {
      hits = search(await load(), query);
      message = hits.length ? `글 ${hits.length}개를 찾았습니다.` : '맞는 글이 없습니다. 검색어를 줄이거나 다른 말로 찾아보세요.';
    } catch {
      message = '검색 목록을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 입력해 주세요.';
    }
  }
  if (mine !== turn) return;
  list.replaceChildren(...hits.map((hit) => row(hit, terms)));
  note.textContent = message;
  announce.textContent = message;
}

let timer = 0;
input.addEventListener('focus', () => void load().catch(() => {}), { once: true });
input.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(run, 200); });
form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); void run(); });

input.value = new URLSearchParams(location.search).get('q') ?? '';
if (input.value) void run();
