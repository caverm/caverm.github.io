import { Client, LogLevel } from '@notionhq/client';
import { SyncError, normalizeId, type NotionApi, type NotionPage } from './types.ts';

const NOTION_VERSION = '2026-12-01';
const DATA_SOURCE_LIMIT = 10_000;

const codeOf = (error: unknown) => (error as { code?: string })?.code ?? '';

/** Notion 오류를 해결 방법이 있는 문장으로 바꾼다. 응답 원문은 로그에 남기지 않는다. */
export function explain(error: unknown): string {
  if (error instanceof SyncError) return error.message;
  const code = codeOf(error);
  const known: Record<string, string> = {
    unauthorized: 'Notion 토큰이 틀렸거나 만료됐습니다. 새 토큰을 GitHub Secret NOTION_TOKEN에 등록하세요.',
    restricted_resource: 'Notion 연결에 읽기 권한이 없습니다. 연결의 Read content 권한을 확인하세요.',
    object_not_found: 'Notion에서 찾을 수 없습니다. 연결의 Content access에 블로그 DB가 있는지 확인하세요.',
    rate_limited: 'Notion 요청 한도를 넘었습니다. 잠시 뒤 다시 실행하세요.',
  };
  return known[code] ?? `Notion 요청이 실패했습니다(${code || (error as Error)?.name || '원인 모름'}). 잠시 뒤 다시 실행하세요.`;
}

export function createNotionApi(options: { token: string; dataSourceId: string; fetch?: typeof fetch; retryDelayMs?: number }): NotionApi {
  const notion = new Client({
    auth: options.token,
    notionVersion: NOTION_VERSION,
    logLevel: LogLevel.ERROR,
    logger: () => {}, // Actions 로그는 공개되므로 SDK 로그를 쓰지 않는다.
    retry: { maxRetries: 4, initialRetryDelayMs: options.retryDelayMs ?? 1000 },
    ...(options.fetch && { fetch: options.fetch as any }),
  });
  const data_source_id = options.dataSourceId;

  const markdownOf = (page_id: string) => notion.pages.retrieveMarkdown({ page_id, markdown_version: 'v2' });

  return {
    async getSchema() {
      const source: any = await notion.dataSources.retrieve({ data_source_id });
      return Object.fromEntries(
        Object.entries<any>(source.properties ?? {}).map(([name, p]) => [
          name,
          { type: p.type, options: (p[p.type]?.options ?? []).map((o: { name: string }) => o.name) },
        ]),
      );
    },

    async listPublished(statusType, properties) {
      const pages = new Map<string, NotionPage>();
      let start_cursor: string | undefined;
      do {
        const res: any = await notion.dataSources.query({
          data_source_id,
          filter: { property: '상태', [statusType]: { equals: '발행' } } as any,
          // 2026-12-01 버전부터는 이름을 적은 속성만 온다. 적지 않으면 제목만 온다.
          filter_properties: properties,
          page_size: 100,
          ...(start_cursor && { start_cursor }),
        });
        if (!Array.isArray(res.results) || res.request_status?.type === 'incomplete' || pages.size >= DATA_SOURCE_LIMIT) {
          throw new SyncError('Notion이 글 목록을 끝까지 주지 않았습니다. 아무것도 바꾸지 않고 멈춥니다.');
        }
        for (const page of res.results) {
          if (page.object !== 'page' || !page.properties) continue;
          const absent = properties.filter((name) => !(name in page.properties));
          if (absent.length) throw new SyncError(`Notion이 요청한 속성을 보내지 않았습니다: ${absent.join(', ')}. 아무것도 바꾸지 않고 멈춥니다.`);
          pages.set(normalizeId(page.id), page);
        }
        if (res.has_more && !res.next_cursor) throw new SyncError('Notion 글 목록의 다음 쪽 정보가 없습니다. 아무것도 바꾸지 않고 멈춥니다.');
        start_cursor = res.has_more ? res.next_cursor : undefined;
      } while (start_cursor);
      return [...pages.values()];
    },

    async getPage(id) {
      return (await notion.pages.retrieve({ page_id: id })) as unknown as NotionPage;
    },

    /** 긴 글은 일부가 <unknown>으로 비어 온다. 그 부분을 다시 받아 제자리에 넣는다. */
    async getMarkdown(id) {
      const warnings: string[] = [];
      const first = await markdownOf(id);
      if (typeof first.markdown !== 'string') throw new SyncError('Notion이 본문을 주지 않았습니다.');
      let markdown = first.markdown;
      const queue = [...(first.unknown_block_ids ?? [])];
      for (let count = 0; queue.length; count++) {
        if (count >= 200) throw new SyncError('글이 너무 길어 전부 받지 못했습니다. 글을 나눠 주세요.');
        const blockId = queue.shift()!;
        const key = normalizeId(blockId);
        const tag = [...markdown.matchAll(/^([ \t]*)<unknown\b[^>\n]*?\/>/gm)].find((m) => normalizeId(m[0]).includes(key));
        let part;
        try {
          part = await markdownOf(blockId);
        } catch (error) {
          if (codeOf(error) !== 'object_not_found') throw error;
          warnings.push('연결에 읽기 권한이 없는 블록이 있어 빠졌습니다.');
          if (tag) markdown = markdown.slice(0, tag.index) + markdown.slice(tag.index + tag[0].length);
          continue;
        }
        if (!tag) throw new SyncError('긴 글의 나머지 부분을 제자리에 넣지 못했습니다. 글을 나눠 주세요.');
        const body = part.markdown.split('\n').map((l) => (l ? tag[1] + l : l)).join('\n');
        markdown = markdown.slice(0, tag.index) + body + markdown.slice(tag.index + tag[0].length);
        queue.push(...(part.unknown_block_ids ?? []).filter((b) => normalizeId(b) !== key));
      }
      return { markdown, warnings };
    },
  };
}
