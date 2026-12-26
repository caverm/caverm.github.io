import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORY_IDS, CTF_FIELDS } from './lib/site.ts';

const httpUrl = z.url({ protocol: /^https?$/ });

/**
 * 글 파일의 속성. 사이트는 이 파일들만 읽고 Notion은 전혀 모른다.
 * 주소는 파일 이름(<slug>.md)으로 정해진다.
 */
const posts = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/posts', generateId: ({ entry }) => entry.replace(/\.md$/, '') }),
  schema: ({ image }) =>
    z.strictObject({
      title: z.string().trim().min(1),
      summary: z.string().trim().min(1),
      category: z.enum(CATEGORY_IDS),
      date: z.coerce.date(),
      tags: z.array(z.string().trim().min(1)).default([]),
      cover: image().optional(),
      /** 예시 글 표시. 배지를 붙이고 검색 엔진과 RSS에서 뺀다. */
      sample: z.boolean().default(false),
      /** 동기화가 관리하는 글에만 있다. 이 값이 없는 글은 동기화가 건드리지 않는다. */
      notionId: z.string().optional(),

      // CTF 풀이
      contest: z.string().optional(),
      field: z.enum(CTF_FIELDS).optional(),
      difficulty: z.string().optional(),
      tools: z.array(z.string()).default([]),

      // 보안 뉴스 후기
      source: z.string().optional(),
      sourceUrl: httpUrl.optional(),
      sourceDate: z.coerce.date().optional(),

      // 보안 사고 동향
      incidentDate: z.coerce.date().optional(),
      industry: z.string().optional(),
      attackTypes: z.array(z.string()).default([]),
      cves: z.array(z.string().regex(/^CVE-\d{4}-\d{4,}$/)).default([]),

      // 컴플라이언스 공부
      standard: z.string().optional(),
      clause: z.string().optional(),
      effectiveDate: z.coerce.date().optional(),
    }),
});

export const collections = { posts };
