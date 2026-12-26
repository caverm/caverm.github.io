import { CATEGORIES } from '../lib/site.ts';
import { getPosts, isoDate, postUrl } from '../lib/posts.ts';
import { toPlainText, type SearchEntry } from '../lib/search.ts';

export async function GET() {
  const entries: SearchEntry[] = (await getPosts()).map((post) => ({
    url: postUrl(post),
    title: post.data.title,
    summary: post.data.summary,
    category: CATEGORIES[post.data.category].name,
    date: isoDate(post.data.date),
    tags: post.data.tags,
    sample: post.data.sample,
    text: toPlainText(post.rendered?.html ?? ''),
  }));
  return new Response(JSON.stringify(entries), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
