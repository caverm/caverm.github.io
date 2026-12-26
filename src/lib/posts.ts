import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

/** 최신 글부터. 날짜가 같으면 주소 순으로 고정한다. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

export const postUrl = (post: Post) => `/posts/${post.id}/`;

export function tagSlug(tag: string): string {
  return tag.normalize('NFC').toLowerCase()
    .replaceAll('+', ' plus ').replaceAll('#', ' sharp ')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'etc';
}
export const tagUrl = (tag: string) => `/tags/${tagSlug(tag)}/`;

export function getTags(posts: Post[]) {
  const tags = new Map<string, { name: string; posts: Post[] }>();
  for (const post of posts) {
    for (const [slug, name] of new Map(post.data.tags.map((t) => [tagSlug(t), t]))) {
      const tag = tags.get(slug) ?? { name, posts: [] };
      tag.posts.push(post);
      tags.set(slug, tag);
    }
  }
  return [...tags].map(([slug, tag]) => ({ slug, ...tag }))
    .sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name, 'ko'));
}

// 날짜만 있는 값은 UTC 자정으로 읽히므로 UTC로 표시해야 하루가 밀리지 않는다.
const ko = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeZone: 'UTC' });
export const formatDate = (date: Date) => ko.format(date);
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);
/** 차례에 쓰는 짧은 날짜. 예: 2026. 12. 27. */
export const dotDate = (date: Date) => `${isoDate(date).replaceAll('-', '. ')}.`;

/** 순서를 유지하며 쓴 달로 묶는다. */
export function byMonth(posts: Post[]): [string, Post[]][] {
  const months = new Map<string, Post[]>();
  for (const post of posts) {
    const month = `${post.data.date.getUTCFullYear()}년 ${post.data.date.getUTCMonth() + 1}월`;
    months.set(month, [...(months.get(month) ?? []), post]);
  }
  return [...months];
}
