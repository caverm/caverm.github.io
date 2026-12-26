export const SITE = {
  title: '너무달고나',
  author: '목표를 센터에 넣고 스위치',
  description: '정보보안을 공부하며 남기는 CTF 풀이, 뉴스 후기, 사고 동향, 컴플라이언스 기록',
  github: 'https://github.com/caverm',
} as const;

/**
 * giscus 댓글 설정. 비밀 값이 아니다. categoryId가 비어 있으면 댓글을 숨긴다.
 * categoryId는 https://giscus.app/ko 에서 저장소와 카테고리를 고르면 나온다(README 참고).
 */
export const COMMENTS: Record<'repo' | 'repoId' | 'category' | 'categoryId', string> = {
  repo: 'caverm/caverm.github.io',
  repoId: 'R_kgDOVVaU-g',
  category: 'Announcements',
  categoryId: '',
};

export const CATEGORY_IDS = ['ctf', 'news', 'incident', 'compliance'] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export const CATEGORIES: Record<CategoryId, { name: string; description: string }> = {
  ctf: { name: 'CTF 풀이', description: '대회와 워게임 문제를 푼 과정과 배운 점' },
  news: { name: '보안 뉴스 후기', description: '보안 기사를 읽고 정리한 내용과 생각' },
  incident: { name: '보안 사고 동향', description: '공개된 침해 사고의 경위와 시사점' },
  compliance: { name: '컴플라이언스 공부', description: '보안 인증과 법령의 요구 사항 정리' },
};

export const CTF_FIELDS = ['web', 'pwn', 'rev', 'crypto', 'forensics', 'misc'] as const;
