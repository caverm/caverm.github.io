/**
 * Notion Markdown(v2)을 이 블로그가 읽는 Markdown으로 바꾼다.
 *
 * Notion은 표준 Markdown에 <callout>, <toggle>, <b>, <code> 같은 전용 태그를 섞어 준다.
 * 이 태그를 하나씩 해석하고, 모르는 태그는 버리지 않고 글자로 남기며 경고한다.
 */
export interface ConvertOptions {
  /** Notion 페이지 ID(하이픈 없는 32자) → 발행된 글 slug */
  postSlugs?: Map<string, string>;
}
export interface ConvertResult {
  markdown: string;
  /** 본문의 `notion-image:N` 자리에 들어갈 원본 이미지 주소 */
  images: string[];
  warnings: string[];
}

const ZWSP = '\u200b';
const BLOCK_TAGS = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'quote', 'callout', 'toggle', 'ul', 'ol', 'li', 'todo', 'equation', 'table',
  'columns', 'column', 'tabs', 'tab', 'synced-block', 'synced-block-reference', 'image', 'file', 'pdf', 'audio',
  'video', 'bookmark', 'embed', 'table-of-contents', 'page', 'database', 'folder', 'mail', 'meeting-notes',
  'custom-block', 'external_object_instance', 'unknown',
]);
/** 작성 안내용 콜아웃 표시. 템플릿에만 쓰고 사이트에는 올리지 않는다. */
export const GUIDE_ICON = '✏';

interface Tag { name: string; attrs: Record<string, string>; selfClosing: boolean; end: number }

/** `text[at]`이 여는 태그면 해석한다. 속성값 속 `>`에 속지 않도록 따옴표를 따라간다. */
function readTag(text: string, at: number): Tag | undefined {
  const name = /^<([a-z][a-z0-9_-]*)(?=[\s/>])/i.exec(text.slice(at, at + 40))?.[1];
  if (!name) return;
  const attrs: Record<string, string> = {};
  const attr = /\s+([a-z][a-z0-9_-]*)(?:="((?:[^"\\]|\\.)*)")?/iy;
  let i = at + 1 + name.length;
  for (;;) {
    attr.lastIndex = i;
    const m = attr.exec(text);
    if (!m) break;
    attrs[m[1]!] = decode((m[2] ?? '').replace(/\\(.)/g, '$1'));
    i = attr.lastIndex;
  }
  const close = /\s*(\/?)>/y;
  close.lastIndex = i;
  const m = close.exec(text);
  return m ? { name: name.toLowerCase(), attrs, selfClosing: m[1] === '/', end: close.lastIndex } : undefined;
}

const decode = (s: string) =>
  s.replace(/&(quot|amp|lt|gt|#39);/g, (_, e) => ({ quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'" })[e as string]!);

/** 여는 태그 뒤 `from`부터 짝이 맞는 닫는 태그를 찾는다. 코드와 이스케이프는 건너뛴다. */
function findClose(text: string, from: number, name: string): { start: number; end: number } | undefined {
  // 코드 안은 모두 글자다. 안에 있는 `</code>`는 Notion이 백슬래시를 넣어 구분해 준다.
  if (name === 'code') {
    const start = text.indexOf('</code>', from);
    return start < 0 ? undefined : { start, end: start + 7 };
  }
  let depth = 1;
  let i = from;
  while (i < text.length) {
    if (i === 0 || text[i - 1] === '\n') {
      const fence = /^[ \t]*(`{3,}|~{3,})[^\n]*/.exec(text.slice(i));
      if (fence) {
        const close = new RegExp(`\\n[ \\t]*${fence[1]![0]}{${fence[1]!.length},}[ \\t]*(?=\\n|$)`).exec(text.slice(i));
        if (!close) return;
        i += close.index + close[0].length;
        continue;
      }
    }
    if (text[i] === '\\') { i += 2; continue; }
    if (text[i] === '<') {
      if (text.startsWith('<code>', i)) {
        const end = text.indexOf('</code>', i);
        i = end < 0 ? i + 6 : end + 7;
        continue;
      }
      if (text.startsWith(`</${name}>`, i)) {
        if (--depth === 0) return { start: i, end: i + name.length + 3 };
        i += name.length + 3;
        continue;
      }
      const tag = readTag(text, i);
      if (tag) {
        if (tag.name === name && !tag.selfClosing) depth++;
        i = tag.end;
        continue;
      }
    }
    i++;
  }
  return;
}

export function convert(source: string, options: ConvertOptions = {}): ConvertResult {
  const images: string[] = [];
  const warnings = new Set<string>();
  const warn = (message: string) => void warnings.add(message);
  const slugs = options.postSlugs ?? new Map<string, string>();

  // ── 주소 ────────────────────────────────────────────────
  /** 발행된 글이면 사이트 주소로, 비공개 Notion 주소면 undefined로 바꾼다. */
  function publicUrl(raw: string): string | undefined {
    const url = raw.trim();
    const internal = /^\/[0-9a-f-]{32}/i.test(url) || /^https?:\/\/([a-z0-9-]+\.)*(notion\.so|app\.notion\.com)(\/|$)/i.test(url);
    if (!internal) return /^(https?:\/\/|mailto:)/i.test(url) ? url : undefined;
    const id = /([0-9a-f]{32})(?=[?#/]|$)/i.exec(url.replace(/-/g, ''))?.[1]?.toLowerCase();
    const slug = id && slugs.get(id);
    return slug ? `/posts/${slug}/` : undefined;
  }
  const link = (label: string, url: string): string => {
    const target = publicUrl(url);
    if (target) return `[${label}](${/[\s<>]/.test(target) ? encodeURI(target) : target})`;
    warn('발행되지 않은 Notion 페이지나 잘못된 주소로 가는 링크는 글자만 남겼습니다.');
    return label;
  };
  const image = (caption: string, url: string): string => {
    if (!caption.trim()) warn('설명(캡션)이 없는 이미지가 있습니다. 화면 낭독기 사용자를 위해 캡션을 적어 주세요.');
    images.push(decode(url));
    return `![${caption}](notion-image:${images.length - 1})`;
  };

  // ── 문장 안 ──────────────────────────────────────────────
  function codeSpan(raw: string, cell: boolean): string {
    // Notion 출력 확인 결과: `</code>`는 백슬래시 2개, `<\\/code>`는 4개로 나오고 1개는 원래 글자다.
    let code = raw.replace(/<(\\+)\/code>/g, (m, b: string) => (b.length % 2 ? m : `<${b.slice(2)}/code>`));
    if (cell) code = code.replace(/\|/g, '\\|');
    const longest = Math.max(0, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
    const ticks = '`'.repeat(longest + 1);
    const pad = /^`|`$|^ .* $/.test(code) ? ' ' : '';
    return code === '' ? '' : `${ticks}${pad}${code}${pad}${ticks}`;
  }

  function emphasis(marker: string, inner: string, before: string, after: string): string {
    const [, lead, text, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
    if (!text) return inner;
    // 문장부호로 시작하거나 끝나는 강조가 영문, 숫자, 다른 강조와 붙으면 Markdown이 인식하지 못한다.
    const punct = /[!-/:-@[-`{-~]/;
    const word = /[A-Za-z0-9]/;
    const open = !lead && (before === '*' || before === '~') ? ZWSP : '';
    const innerOpen = !lead && word.test(before) && punct.test(text[0]!) ? ZWSP : '';
    const innerClose = !tail && word.test(after) && punct.test(text.at(-1)!) ? ZWSP : '';
    return `${lead}${open}${marker}${innerOpen}${text}${innerClose}${marker}${tail}`;
  }

  function inline(text: string, cell = false): string {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const ch = text[i]!;
      if (ch === '\\' && i + 1 < text.length) { out += text.slice(i, i + 2); i += 2; continue; }
      if (ch === '|' && cell) { out += '\\|'; i++; continue; }
      if (ch === '`') {
        const ticks = /^`+/.exec(text.slice(i))![0];
        const end = new RegExp(`(?<!\`)${ticks}(?!\`)`).exec(text.slice(i + ticks.length));
        const stop = end ? i + ticks.length + end.index + ticks.length : i + ticks.length;
        out += text.slice(i, stop);
        i = stop;
        continue;
      }
      if (ch === '$') {
        const m = /^\$((?:[^$\\]|\\[\s\S])+)\$/.exec(text.slice(i));
        if (m) { out += `$$${m[1]}$$`; i += m[0].length; } else { out += '\\$'; i++; }
        continue;
      }
      if (ch === '[' || (ch === '!' && text[i + 1] === '[')) {
        const parsed = readLink(text, ch === '!' ? i + 1 : i);
        if (parsed) {
          if (parsed.citation) out += link(escapeText(parsed.label), parsed.url);
          else if (ch === '!') out += image(parsed.label, parsed.url);
          else out += link(inline(parsed.label, cell), parsed.url);
          i = parsed.end;
          continue;
        }
        out += ch;
        i++;
        continue;
      }
      if (ch !== '<') { out += ch; i++; continue; }

      if (/^<(https?:\/\/|mailto:)[^\s<>]+>/i.test(text.slice(i))) {
        const stop = text.indexOf('>', i) + 1;
        out += link(escapeText(text.slice(i + 1, stop - 1)), text.slice(i + 1, stop - 1));
        i = stop;
        continue;
      }
      const tag = readTag(text, i);
      if (!tag) { out += '\\<'; i++; continue; }
      if (tag.name === 'br') { out += '<br />'; i = tag.end; continue; }
      if (tag.name === 'date') { out += dateText(tag.attrs); i = tag.end; continue; }
      if (tag.name === 'link-preview') {
        const url = tag.attrs['url'] || tag.attrs['source'] || '';
        if (url) out += link(escapeText(url), url);
        i = tag.end;
        continue;
      }
      const close = tag.selfClosing ? { start: tag.end, end: tag.end } : findClose(text, tag.end, tag.name);
      const body = close && text.slice(tag.end, close.start);
      if (close && body !== undefined) {
        if (tag.name === 'code') {
          out += codeSpan(body, cell);
          i = close.end;
          continue;
        }
        const marker = { b: '**', i: '*', s: '~~' }[tag.name];
        if (marker) {
          out += emphasis(marker, inline(body, cell), out.at(-1) ?? '', text[close.end] ?? '');
          i = close.end;
          continue;
        }
        if (tag.name === 'u' || tag.name === 'span') { out += inline(body, cell); i = close.end; continue; }
        if (tag.name === 'mention') {
          const url = tag.attrs['url'] ?? '';
          if (/^https?:/.test(url) && body) out += link(escapeText(decode(body)), url);
          else {
            // 사용자 멘션에는 실명이 들어 있으므로 공개하지 않는다.
            warn('사용자나 Notion 항목 멘션은 옮기지 않았습니다. 필요하면 글자로 직접 쓰세요.');
          }
          i = close.end;
          continue;
        }
        if (tag.name === 'unknown') {
          warn(`지원하지 않는 블록(${tag.attrs['alt'] || '종류 모름'})은 옮기지 못했습니다.`);
          i = close.end;
          continue;
        }
      }
      warn(`모르는 태그 <${tag.name}>를 글자로 표시했습니다.`);
      out += '\\<';
      i++;
    }
    return out;
  }

  // ── 블록 ────────────────────────────────────────────────
  function blocks(text: string): string[] {
    const lines = text.split('\n');
    const out: string[] = [];
    const push = (chunk: string[], indent = '') => {
      if (!chunk.length) return;
      if (out.length && out.at(-1) !== '') out.push('');
      out.push(...chunk.map((l) => (l ? indent + l : '')), '');
    };
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n]!;
      const indent = /^[ \t]*/.exec(line)![0];
      const rest = line.slice(indent.length);

      const fence = /^(`{3,}|~{3,})/.exec(rest)?.[1];
      if (fence) {
        const close = new RegExp(`^[ \\t]*${fence[0]}{${fence.length},}[ \\t]*$`);
        let end = n + 1;
        while (end < lines.length && !close.test(lines[end]!)) end++;
        const body = lines.slice(n + 1, end);
        // 템플릿에서 채우지 않은 빈 코드 블록은 뺀다.
        if (body.some((l) => l.trim())) out.push(...lines.slice(n, end + 1));
        n = end;
        continue;
      }
      if (rest.trim() === '$$') {
        let end = n + 1;
        while (end < lines.length && lines[end]!.trim() !== '$$') end++;
        out.push(...lines.slice(n, end + 1));
        n = end;
        continue;
      }
      const tag = rest.startsWith('<') ? readTag(rest, 0) : undefined;
      if (tag && BLOCK_TAGS.has(tag.name)) {
        if (tag.selfClosing) {
          push(block(tag, ''), indent);
          if (rest.slice(tag.end).trim()) out.push(indent + inline(rest.slice(tag.end)));
          continue;
        }
        const remaining = [rest, ...lines.slice(n + 1)].join('\n');
        const close = findClose(remaining, tag.end, tag.name);
        if (close) {
          const body = remaining.slice(tag.end, close.start).split('\n')
            .map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l)).join('\n').replace(/^\n+|\n+$/g, '');
          push(block(tag, body), indent);
          n += remaining.slice(0, close.end).split('\n').length - 1;
          const after = lines[n]!.slice(lines[n]!.lastIndexOf(`</${tag.name}>`) + tag.name.length + 3);
          if (after.trim()) out.push(indent + inline(after));
          continue;
        }
      }
      // 글자로 쓴 `:::`가 콜아웃 문법으로 해석되지 않게 한다.
      // 할 일 목록은 기호를 바꿔 앞의 글머리 목록과 합쳐지지 않게 한다.
      out.push(inline(line.replace(/^(\s*)- (?=\[[ xX]\] )/, '$1* ')).replace(/^(\s*(?:(?:[-*+>]|\d+[.)]|\[[ xX]\])\s+)*):::/, '$1\\:::'));
    }
    while (out.at(-1) === '') out.pop();
    while (out[0] === '') out.shift();
    return out;
  }

  const oneLine = (text: string) => inline(text.split('\n').map((l) => l.trim()).filter(Boolean).join(' '));

  function directive(open: string, body: string[]): string[] {
    const nested = Math.max(0, ...body.map((l) => /^[\s>]*(?:[-*+]\s+|\d+\.\s+)*(:{3,})/.exec(l)?.[1]!.length ?? 0));
    const colons = ':'.repeat(Math.max(3, nested + 1));
    return [`${colons}${open}`, ...body, colons];
  }

  /** 첫 줄(제목)과 나머지 내용을 나눈다. */
  function splitTitle(body: string): [string, string] {
    const at = body.search(/\n[ \t]*\n/);
    const title = at < 0 ? body : body.slice(0, at);
    return [/^<p\s*\/>$/.test(title.trim()) ? '' : title, at < 0 ? '' : body.slice(at).replace(/^\s*\n/, '')];
  }

  function toggle(title: string, body: string, heading?: string): string[] {
    // 제목의 코드 안에 짝이 안 맞는 대괄호가 있으면 토글 문법이 깨지므로 일반 글자로 바꾼다.
    const label = oneLine(title).replace(/<br \/>/g, ' ')
      .replace(/(`+)(.+?)\1(?!`)/g, (m, _t, code: string) => (balanced(code) ? m : escapeText(code.trim()))) || '펼쳐 보기';
    const attrs = /^h[1-4]$/.test(heading ?? '') ? `{heading=${heading}}` : '';
    return directive(`toggle[${label}]${attrs}`, blocks(body));
  }

  function listItem(marker: string, body: string): string[] {
    const [first = '', ...rest] = blocks(body);
    const pad = ' '.repeat(/^\S+/.exec(marker)![0].length + 1);
    return [`${marker}${first}`, ...rest.map((l) => (l ? pad + l : ''))];
  }

  function elements(body: string, name: string): { attrs: Record<string, string>; body: string }[] {
    const found: { attrs: Record<string, string>; body: string }[] = [];
    let i = 0;
    while ((i = body.indexOf(`<${name}`, i)) >= 0) {
      const tag = readTag(body, i);
      if (!tag || tag.name !== name) { i++; continue; }
      const close = tag.selfClosing ? { start: tag.end, end: tag.end } : findClose(body, tag.end, name);
      if (!close) break;
      found.push({ attrs: tag.attrs, body: body.slice(tag.end, close.start).replace(/^\n+|\n+$/g, '') });
      i = close.end;
    }
    return found;
  }

  function media(kind: string, tag: Tag, body: string): string[] {
    const url = decode(tag.attrs['source'] || tag.attrs['src'] || '');
    const caption = oneLine(body);
    if (kind === '북마크' || kind === '임베드') {
      if (kind === '임베드') warn('임베드는 링크로 바꿨습니다.');
      return url ? [link(caption || escapeText(url), url)] : [];
    }
    if (/^https:\/\//.test(url) && !/[?&]X-Amz-|notion|amazonaws\.com/i.test(url)) {
      warn(`${kind} 블록은 링크로 바꿨습니다.`);
      return [link(caption || escapeText(url), url)];
    }
    warn(`Notion에 올린 ${kind}은 옮기지 않습니다. 이미지로 바꾸거나 외부 링크를 쓰세요.`);
    return caption ? [`(${kind}: ${caption})`] : [];
  }

  function block(tag: Tag, body: string): string[] {
    switch (tag.name) {
      case 'p': return blocks(body);
      case 'h1': case 'h2': case 'h3': case 'h4': {
        const title = oneLine(body);
        return title ? [`${'#'.repeat(Number(tag.name[1]))} ${title}`] : [];
      }
      case 'quote': return blocks(body).map((l) => (l ? `> ${l}` : '>'));
      case 'callout': {
        const icon = tag.attrs['icon'] ?? '';
        if (icon.startsWith(GUIDE_ICON)) return [];
        const emoji = /^\p{Extended_Pictographic}/u.test(icon) || /^[\p{Regional_Indicator}\d#*]/u.test(icon);
        const attrs = [emoji && `icon="${icon}"`, /^[a-z]+(_bg)?$/.test(tag.attrs['color'] ?? '') && `color="${tag.attrs['color']}"`]
          .filter(Boolean).join(' ');
        return directive(`callout${attrs && `{${attrs}}`}`, blocks(body));
      }
      case 'toggle': return toggle(...splitTitle(body), tag.attrs['heading']);
      case 'tabs': return elements(body, 'tab').flatMap((t) => ['', ...toggle(...splitTitle(t.body))]).slice(1);
      case 'ul': case 'ol':
        return elements(body, 'li').flatMap((li, k) => listItem(tag.name === 'ul' ? '- ' : `${k + 1}. `, li.body));
      case 'li': return listItem('- ', body);
      case 'todo': return listItem(tag.attrs['checked'] === 'true' ? '* [x] ' : '* [ ] ', body);
      case 'equation': return body.trim() ? ['$$', ...body.trim().split('\n'), '$$'] : [];
      case 'table': {
        const rows = elements(body, 'tr').map((tr) =>
          elements(tr.body.replace(/<th(?=[\s>/])/g, '<td').replace(/<\/th>/g, '</td>'), 'td')
            .map((td) => inline(td.body.split('\n').map((l) => l.trim()).filter(Boolean).join(' '), true)));
        if (!rows.length) return [];
        const width = Math.max(...rows.map((r) => r.length));
        const line = (r: string[]) => `| ${Array.from({ length: width }, (_, k) => r[k] ?? '').join(' | ')} |`;
        const head = tag.attrs['header-row'] === 'true' ? rows.shift()! : [];
        return [line(head), `|${' --- |'.repeat(width)}`, ...rows.map(line)];
      }
      case 'columns': return elements(body, 'column').flatMap((c) => ['', ...blocks(c.body)]).slice(1);
      case 'column': case 'synced-block': case 'synced-block-reference': return blocks(body);
      case 'image': return tag.attrs['source'] ? [image(oneLine(body), tag.attrs['source'])] : [];
      case 'bookmark': return media('북마크', tag, body);
      case 'embed': return media('임베드', tag, body);
      case 'file': return media('파일', tag, body);
      case 'pdf': return media('PDF', tag, body);
      case 'audio': return media('오디오', tag, body);
      case 'video': return media('동영상', tag, body);
      case 'table-of-contents': return []; // 목차는 사이트가 만든다.
      default: {
        const names: Record<string, string> = {
          page: '하위 페이지', database: '데이터베이스', folder: '폴더', mail: '메일', 'meeting-notes': '회의록',
          'custom-block': '사용자 정의 블록', external_object_instance: '외부 앱 임베드',
          unknown: tag.attrs['alt'] || '종류 모름',
        };
        warn(`지원하지 않는 블록(${names[tag.name] ?? tag.name})은 옮기지 못했습니다.`);
        return [];
      }
    }
  }

  const markdown = blocks(source.replace(/\r\n?/g, '\n')).join('\n').replace(/^\n+|\s+$/g, '');
  return { markdown: tidyBlankLines(markdown), images, warnings: [...warnings] };
}

function balanced(text: string): boolean {
  let depth = 0;
  for (const ch of text) if ((ch === '[' && ++depth) || (ch === ']' && --depth < 0)) { if (depth < 0) return false; }
  return depth === 0;
}

const escapeText = (s: string) => s.replace(/[\\`*_[\]<>~$|]/g, '\\$&');

function readLink(text: string, at: number): { label: string; url: string; end: number; citation?: boolean } | undefined {
  let i = at + 1;
  let depth = 1;
  for (; i < text.length && depth; i++) {
    if (text[i] === '\\') i++;
    else if (text.startsWith('<code>', i)) i = Math.max(i, text.indexOf('</code>', i));
    else if (text[i] === '[') depth++;
    else if (text[i] === ']') depth--;
  }
  if (depth) return;
  const label = text.slice(at + 1, i - 1);
  if (/^\^https?:\/\/\S+$/.test(label)) return { label: label.slice(1), url: label.slice(1), end: i, citation: true };
  if (text[i] !== '(') return;
  const start = i + 1;
  let paren = 1;
  for (i = start; i < text.length && paren; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '(') paren++;
    else if (text[i] === ')') paren--;
  }
  if (paren) return;
  return { label, url: text.slice(start, i - 1).replace(/^<|>$/g, ''), end: i };
}

function dateText(a: Record<string, string>): string {
  const one = (d?: string, t?: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? '');
    return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일${t ? ` ${t}` : ''}` : '';
  };
  return [one(a['start'], a['start-time']), one(a['end'], a['end-time'])].filter(Boolean).join(' – ');
}

/** 코드 밖에서 연속한 빈 줄을 하나로 줄인다. */
function tidyBlankLines(markdown: string): string {
  let fence = '';
  const out: string[] = [];
  for (const line of markdown.split('\n')) {
    const m = /^[\s>]*(`{3,}|~{3,})/.exec(line)?.[1];
    if (m && !fence) fence = m;
    else if (m && fence && m[0] === fence[0] && m.length >= fence.length && /^[\s>]*[`~]+\s*$/.test(line)) fence = '';
    if (!fence && line.trim() === '' && out.at(-1)?.trim() === '') continue;
    out.push(line);
  }
  return out.join('\n');
}
