import { readStatus } from './properties.ts';
import type { NotionApi } from './types.ts';

export interface PruneResult {
  /** 지워도 된다고 확인된 slug */
  remove: string[];
  kept: { slug: string; reason: string }[];
  /** 한꺼번에 너무 많아 멈췄으면 true */
  blocked: boolean;
}

/**
 * 발행 목록에 없는 글을 지워도 되는지 하나씩 확인한다.
 *
 * "목록에 없다"는 이유만으로는 지우지 않는다. 그 글을 직접 조회해서
 * 상태가 내림이나 초안이거나 휴지통에 있다고 확인된 때만 지운다.
 * 오류, 권한 없음, 빈 응답, 알 수 없는 상태는 모두 "그대로 둔다"로 처리한다.
 */
export async function findRemovals(
  api: Pick<NotionApi, 'getPage'>,
  managed: { slug: string; notionId: string }[],
  publishedIds: Set<string>,
  allowMassDelete = false,
): Promise<PruneResult> {
  const remove: string[] = [];
  const kept: PruneResult['kept'] = [];
  for (const { slug, notionId } of managed) {
    if (publishedIds.has(notionId)) continue;
    try {
      const page = await api.getPage(notionId);
      const status = page && readStatus(page);
      if (page?.in_trash === true || status === '내림' || status === '초안') remove.push(slug);
      else kept.push({ slug, reason: page?.is_archived ? 'Notion에서 보관된 글입니다' : '내림 상태를 확인하지 못했습니다' });
    } catch {
      kept.push({ slug, reason: 'Notion에서 글을 조회하지 못했습니다' });
    }
  }
  if (!allowMassDelete && remove.length > 3 && remove.length > managed.length / 2) return { remove, kept, blocked: true };
  return { remove, kept, blocked: false };
}
