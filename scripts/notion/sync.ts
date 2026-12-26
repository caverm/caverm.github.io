import fs from 'node:fs';
import path from 'node:path';
import { explain } from './client.ts';
import { convert } from './convert.ts';
import { download, prepareImage } from './images.ts';
import { checkSchema, isSlug, readMeta, toFrontmatter, type PostMeta } from './properties.ts';
import { findRemovals } from './prune.ts';
import { SyncError, normalizeId, type NotionApi } from './types.ts';

export interface SyncOptions {
  api: NotionApi;
  root: string;
  fetchImage?: typeof fetch;
  retryDelayMs?: number;
  allowMassDelete?: boolean;
  log?: { info(m: string): void; warn(m: string): void; error(m: string): void };
}
export interface SyncResult { written: string[]; removed: string[]; unchanged: string[]; failed: string[]; warnings: number }

interface LocalPost { slug: string; notionId?: string }

function readLocal(dir: string): LocalPost[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((file) => {
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(path.join(dir, file), 'utf8'))?.[1] ?? '';
    const notionId = /^notionId:\s*"?([0-9a-f]{32})"?\s*$/m.exec(head)?.[1];
    return { slug: file.slice(0, -3), ...(notionId && { notionId }) };
  });
}

/** 발행 글을 저장소의 Markdown으로 맞춘다. Notion 전체 장애면 오류를 던지고 파일은 건드리지 않는다. */
export async function sync({ api, root, fetchImage, retryDelayMs, allowMassDelete, log = console }: SyncOptions): Promise<SyncResult> {
  const postsDir = path.join(root, 'src/content/posts');
  const assetsDir = path.join(root, 'src/assets/posts');
  const result: SyncResult = { written: [], removed: [], unchanged: [], failed: [], warnings: 0 };
  const warn = (m: string) => { result.warnings++; log.warn(m); };
  const fail = (name: string, m: string) => { result.failed.push(name); log.error(`${name}: ${m}`); };

  const { statusType, usable, warnings } = checkSchema(await api.getSchema());
  warnings.forEach(warn);
  const pages = await api.listPublished(statusType, usable);
  log.info(`Notion에서 발행 글 ${pages.length}개를 찾았습니다.`);

  const local = readLocal(postsDir);
  const bySlug = new Map(local.map((p) => [p.slug, p]));
  const byId = new Map(local.filter((p) => p.notionId).map((p) => [p.notionId!, p]));

  // 1. 속성을 검사하고 주소가 겹치는 글을 걸러 낸다.
  const metas: PostMeta[] = [];
  for (const page of pages) {
    try {
      metas.push(readMeta(page));
    } catch (error) {
      const title = (page.properties['제목']?.title ?? []).map((t: any) => t.plain_text).join('') || '제목 없는 글';
      fail(title, explain(error));
    }
  }
  const ready = metas.filter((meta) => {
    const owner = bySlug.get(meta.slug);
    const same = metas.filter((m) => m.slug === meta.slug);
    if (owner?.notionId === meta.notionId) return true;
    if (owner) {
      fail(meta.slug, owner.notionId ? '이미 다른 글이 쓰는 slug입니다. 다른 slug를 쓰세요.' : 'Notion 밖에서 만든 기존 글이 쓰는 slug입니다. 다른 slug를 쓰세요.');
      return false;
    }
    if (same.length > 1) { fail(meta.slug, '발행 글 여러 개가 같은 slug를 씁니다. 하나씩 다르게 바꿔 주세요.'); return false; }
    return true;
  });
  const postSlugs = new Map(ready.map((m) => [m.notionId, m.slug]));

  // 2. 글마다 본문과 이미지를 모두 준비한 뒤 한 번에 쓴다. 하나라도 실패하면 그 글은 이전 상태로 남는다.
  for (const meta of ready) {
    const { slug } = meta;
    try {
      const imageDir = path.join(assetsDir, slug);
      const files = new Map<string, Uint8Array | undefined>();
      const notes = [...meta.warnings];

      const store = async (url: string): Promise<string | undefined> => {
        if (!/^https:\/\//i.test(url)) { notes.push('https가 아닌 이미지를 뺐습니다.'); return; }
        const image = await prepareImage(await download(url, fetchImage, retryDelayMs), (name) => files.has(name) || fs.existsSync(path.join(imageDir, name)));
        if (!image) { notes.push('지원하지 않는 이미지 형식(SVG 등)을 뺐습니다. PNG, JPG, WebP, GIF로 바꿔 주세요.'); return; }
        if (!files.get(image.name)) files.set(image.name, image.data);
        return `../../assets/posts/${slug}/${image.name}`;
      };

      const source = await api.getMarkdown(meta.notionId);
      const body = convert(source.markdown, { postSlugs });
      if (!body.markdown.trim()) throw new SyncError('Notion이 준 본문이 비어 있습니다. 기존 글이 있으면 그대로 둡니다.');
      notes.push(...source.warnings, ...body.warnings);

      const targets: (string | undefined)[] = [];
      for (const url of body.images) targets.push(await store(url));
      const cover = meta.coverUrl && (await store(meta.coverUrl));
      const markdown = body.markdown.replace(/!\[((?:[^\]\\]|\\.)*)\]\(notion-image:(\d+)\)/g, (_, alt: string, n: string) =>
        targets[Number(n)] ? `![${alt}](${targets[Number(n)]})` : alt);

      const file = path.join(postsDir, `${slug}.md`);
      const next = `${toFrontmatter(meta, cover || undefined)}\n${markdown}\n`;
      const stale = fs.existsSync(imageDir) ? fs.readdirSync(imageDir).filter((f) => !files.has(f)) : [];
      const changed = !fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== next || stale.length > 0;

      fs.mkdirSync(postsDir, { recursive: true });
      for (const [name, data] of files) {
        if (!data) continue;
        fs.mkdirSync(imageDir, { recursive: true });
        fs.writeFileSync(path.join(imageDir, name), data);
      }
      if (changed) fs.writeFileSync(file, next);
      for (const name of stale) fs.rmSync(path.join(imageDir, name));

      const before = byId.get(meta.notionId);
      if (before && before.slug !== slug) {
        removePost(postsDir, assetsDir, before.slug);
        notes.push(`주소가 /posts/${before.slug}/에서 바뀌었습니다. 예전 주소의 링크는 더 이상 열리지 않습니다.`);
      }
      (changed ? result.written : result.unchanged).push(slug);
      [...new Set(notes)].forEach((n) => warn(`${slug}: ${n}`));
    } catch (error) {
      fail(slug, explain(error));
    }
  }

  // 3. 내린 글을 지운다. 발행 목록에 있는 글은 처리에 실패했더라도 지우지 않는다.
  const managed = local.filter((p): p is Required<LocalPost> => Boolean(p.notionId));
  const prune = await findRemovals(api, managed, new Set(pages.map((p) => normalizeId(p.id))), allowMassDelete);
  prune.kept.forEach(({ slug, reason }) => warn(`${slug}: ${reason}. 지우지 않고 그대로 둡니다.`));
  if (prune.blocked) {
    fail('삭제 보호', `글 ${prune.remove.length}개가 한꺼번에 지워지려 해서 멈췄습니다. 의도한 일이면 "대량 삭제 허용"을 켜고 직접 실행하세요.`);
  } else {
    for (const slug of prune.remove) {
      removePost(postsDir, assetsDir, slug);
      result.removed.push(slug);
    }
  }
  return result;
}

function removePost(postsDir: string, assetsDir: string, slug: string) {
  fs.rmSync(path.join(postsDir, `${slug}.md`), { force: true });
  if (isSlug(slug)) fs.rmSync(path.join(assetsDir, slug), { recursive: true, force: true });
}
