import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { CATEGORIES, SITE } from '../lib/site.ts';
import { getPosts, postUrl } from '../lib/posts.ts';

export async function GET(context: APIContext) {
  const posts = (await getPosts()).filter((p) => !p.data.sample);
  return rss({
    title: SITE.title, description: SITE.description, site: context.site!,
    customData: '<language>ko</language>',
    items: posts.map((p) => ({
      title: p.data.title, description: p.data.summary, pubDate: p.data.date, link: postUrl(p),
      categories: [CATEGORIES[p.data.category].name, ...p.data.tags],
    })),
  });
}
