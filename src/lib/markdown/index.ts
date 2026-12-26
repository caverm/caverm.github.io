/**
 * 글 본문(Markdown)을 안전한 HTML로 바꾸는 설정.
 *
 * Sätteri는 기본적으로 글 속 HTML을 그대로 출력하고 `javascript:` 링크도 막지 않는다.
 * 공격 페이로드를 다루는 블로그이므로 여기서 전부 텍스트로 바꾼다.
 */
import { satteri } from '@astrojs/markdown-satteri';
import temml from 'temml';
import type { HastPluginEntry, MdastPluginEntry } from 'satteri';

type AnyNode = any;

const PHRASING_PARENTS = new Set([
  'paragraph', 'heading', 'emphasis', 'strong', 'delete', 'link', 'linkReference', 'tableCell',
]);

/** 글 속 HTML: 문장 안에서는 글자로, 블록이면 코드 블록으로 보여 준다. */
const htmlAsText: MdastPluginEntry = {
  name: 'html-as-text',
  html(node: AnyNode, ctx: AnyNode) {
    // 표 안에서 줄을 바꿀 방법이 이것뿐이라, 속성 없는 <br>만 줄바꿈으로 인정한다.
    if (/^<br ?\/?>$/.test(node.value)) return { type: 'break' };
    const parent = ctx.parent(node);
    if (parent && PHRASING_PARENTS.has(parent.type)) return { type: 'text', value: node.value };
    return { type: 'code', lang: 'html', value: node.value };
  },
};

export const CALLOUT_COLORS = [
  'gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red',
] as const;

/** `:::callout`, `:::toggle`만 지원한다. 나머지 `:` 문법은 원문 그대로 되돌린다. */
const directives: MdastPluginEntry = (factory: AnyNode) => {
  const where = factory.fileURL?.pathname ?? '(알 수 없는 파일)';
  const original = (node: AnyNode) =>
    factory.source.slice(node.position.start.offset, node.position.end.offset);
  return {
    name: 'blog-directives',
    options: { position: true },
    textDirective(node: AnyNode) {
      return { type: 'text', value: original(node) };
    },
    leafDirective(node: AnyNode) {
      return { type: 'paragraph', children: [{ type: 'text', value: original(node) }] };
    },
    containerDirective(node: AnyNode) {
      const [first, ...rest] = node.children;
      const label = first?.data?.directiveLabel ? first : undefined;
      const body = label ? rest : node.children;

      if (node.name === 'toggle') {
        const title = label ? label.children : [{ type: 'text', value: '펼쳐 보기' }];
        const depth = Number(/^h([1-4])$/.exec(node.attributes?.heading ?? '')?.[1]);
        return {
          type: 'toggle',
          data: { hName: 'details', hProperties: { className: ['toggle'] } },
          children: [
            {
              type: 'toggleSummary',
              data: { hName: 'summary' },
              children: depth ? [{ type: 'heading', depth, children: title }] : title,
            },
            ...body,
          ],
        };
      }

      if (node.name === 'callout') {
        const color = String(node.attributes?.color ?? '').replace(/_bg$/, '');
        const icon = String(node.attributes?.icon ?? '').slice(0, 8);
        return {
          type: 'callout',
          data: {
            hName: 'aside',
            hProperties: {
              className: ['callout'],
              dataColor: (CALLOUT_COLORS as readonly string[]).includes(color) ? color : 'gray',
            },
          },
          children: [
            ...(icon
              ? [{
                  type: 'calloutIcon',
                  data: { hName: 'span', hProperties: { className: ['callout-icon'], ariaHidden: 'true' } },
                  children: [{ type: 'text', value: icon }],
                }]
              : []),
            {
              type: 'calloutBody',
              data: { hName: 'div', hProperties: { className: ['callout-body'] } },
              children: node.children,
            },
          ],
        };
      }

      console.warn(`[markdown] 지원하지 않는 블록 ":::${node.name}"의 내용만 표시합니다: ${where}`);
      return { type: 'unknownDirective', data: { hName: 'div' }, children: node.children };
    },
  };
};

/** 설명이 있는 이미지는 그림 아래에 설명을 보여 준다. */
const figures: MdastPluginEntry = {
  name: 'figures',
  paragraph(node: AnyNode) {
    const [image, ...rest] = node.children;
    if (rest.length || image?.type !== 'image' || !image.alt) return;
    return {
      type: 'figure',
      data: { hName: 'figure' },
      children: [
        image,
        { type: 'figcaption', data: { hName: 'figcaption' }, children: [{ type: 'text', value: image.alt }] },
      ],
    };
  },
};

/** 글의 가장 큰 제목이 항상 h2가 되게 맞춘다(h1은 글 제목). */
const normalizeHeadings: MdastPluginEntry = () => {
  let shift = 0;
  return {
    name: 'normalize-headings',
    before(root: AnyNode) {
      const depths = root.children.filter((n: AnyNode) => n.type === 'heading').map((n: AnyNode) => n.depth);
      shift = depths.length ? 2 - Math.min(...depths) : 0;
    },
    heading(node: AnyNode, ctx: AnyNode) {
      if (shift) ctx.setField(node, 'depth', Math.min(6, Math.max(2, node.depth + shift)));
    },
  };
};

/** 허용한 주소만 남긴다. 브라우저처럼 제어 문자와 공백을 무시하고 판단한다. */
export function isSafeUrl(url: string, kind: 'link' | 'image'): boolean {
  const compact = url.replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
  const scheme = /^([^/?#:]*):/.exec(compact)?.[1]?.toLowerCase();
  if (scheme === undefined) return true;
  return kind === 'link' ? ['http', 'https', 'mailto'].includes(scheme) : ['http', 'https'].includes(scheme);
}

const safeUrls: HastPluginEntry = {
  name: 'safe-urls',
  element: [
    {
      filter: ['a'],
      visit(node: AnyNode, ctx: AnyNode) {
        const href = node.properties?.href;
        if (typeof href !== 'string') return;
        if (!isSafeUrl(href, 'link')) {
          ctx.setProperty(node, 'href', null);
        } else if (/^(https?:)?\/\//i.test(href)) {
          ctx.setProperty(node, 'rel', 'noopener noreferrer');
        }
      },
    },
    {
      filter: ['img'],
      visit(node: AnyNode, ctx: AnyNode) {
        const src = node.properties?.src;
        if (typeof src === 'string' && !isSafeUrl(src, 'image')) ctx.setProperty(node, 'src', null);
      },
    },
  ],
};

/** 수식은 빌드할 때 MathML로 바꾼다. 브라우저에서 실행되는 코드는 없다. */
const math: HastPluginEntry = {
  name: 'math-to-mathml',
  element: [
    {
      filter: ['pre'],
      visit(node: AnyNode, ctx: AnyNode) {
        const code = node.children[0];
        if (code?.type !== 'element' || !hasClass(code, 'math-display')) return;
        return { type: 'raw', value: `<div class="math">${renderMath(ctx.textContent(code), true)}</div>` } as AnyNode;
      },
    },
    {
      filter: ['code'],
      visit(node: AnyNode, ctx: AnyNode) {
        if (!hasClass(node, 'math-inline')) return;
        return { type: 'raw', value: renderMath(ctx.textContent(node), false) } as AnyNode;
      },
    },
  ],
};

function hasClass(node: AnyNode, name: string): boolean {
  return [node.properties?.className ?? []].flat().some((c) => String(c).split(' ').includes(name));
}

export function renderMath(tex: string, displayMode: boolean): string {
  // trust: false면 \href, \includegraphics 같은 명령을 거부한다.
  return temml.renderToString(tex, { displayMode, throwOnError: false, trust: false });
}

/** 넓은 표가 모바일 화면을 밀어내지 않게 스크롤 상자로 감싼다. */
const scrollableTables: HastPluginEntry = {
  name: 'scrollable-tables',
  element: {
    filter: ['table'],
    visit(node: AnyNode, ctx: AnyNode) {
      ctx.wrapNode(node, {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-wrap'], tabIndex: 0, role: 'region', ariaLabel: '표' },
        children: [],
      });
    },
  },
};

/** 코드 블록 위에 언어 이름과 복사 버튼을 붙인다(Shiki 변환 단계에서 실행). */
export const codeFrame = {
  name: 'code-frame',
  root(root: AnyNode) {
    const pre = root.children[0];
    const lang = pre.properties.dataLanguage;
    const el = (tagName: string, properties: object, children: AnyNode[]) => ({ type: 'element', tagName, properties, children });
    root.children = [
      el('div', { class: 'code' }, [
        el('div', { class: 'code-bar' }, [
          el('span', {}, [{ type: 'text', value: lang === 'plaintext' ? '' : lang }]),
          el('button', { type: 'button', class: 'copy' }, [{ type: 'text', value: '복사' }]),
        ]),
        pre,
      ]),
    ];
  },
};

export const mdastPlugins = [htmlAsText, directives, normalizeHeadings, figures];
export const hastPlugins = [safeUrls, math, scrollableTables];
export const features = {
  // 셸 변수나 금액이 수식으로 바뀌지 않게 `$` 하나는 글자로 둔다. 수식은 `$$x$$`로 쓴다.
  math: { singleDollarTextMath: false },
  directive: true,
  cjkFriendlyEmphasis: true,
  // 명령어의 `--`와 따옴표가 바뀌면 복사했을 때 동작하지 않는다.
  smartPunctuation: false,
};

export const markdownProcessor = () => satteri({ mdastPlugins, hastPlugins, features });
