/** 동기화가 Notion에서 쓰는 최소한의 모양. 시험에서는 가짜 구현으로 바꿔 끼운다. */
export interface NotionPage {
  id: string;
  in_trash: boolean;
  is_archived?: boolean;
  properties: Record<string, any>;
}

export interface NotionApi {
  /** DB 속성 이름 → 종류와 선택지 */
  getSchema(): Promise<Record<string, { type: string; options: string[] }>>;
  /** 상태가 "발행"인 글을 `properties`에 적은 속성과 함께 가져온다. 결과가 완전하지 않으면 오류를 던진다. */
  listPublished(statusType: 'status' | 'select', properties: string[]): Promise<NotionPage[]>;
  getPage(id: string): Promise<NotionPage>;
  getMarkdown(id: string): Promise<{ markdown: string; warnings: string[] }>;
}

/** 원인과 해결 방법을 담은, 그대로 보여 줘도 되는 오류 */
export class SyncError extends Error {}

export const normalizeId = (id: string) => id.replace(/-/g, '').toLowerCase();
