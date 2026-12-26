import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { SyncError } from './types.ts';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_WIDTH = 2400;

/** 파일 이름이나 서버가 알려 준 종류를 믿지 않고 내용의 첫 부분으로 판단한다. SVG는 스크립트를 담을 수 있어 받지 않는다. */
export function sniff(data: Uint8Array): 'png' | 'jpg' | 'webp' | 'gif' | undefined {
  const ascii = (from: number, to: number) => String.fromCharCode(...data.subarray(from, to));
  if (data[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(ascii(0, 6))) return 'gif';
  return;
}

/** Notion 이미지 주소는 서명이 담긴 임시 주소라서 오류나 로그에 절대 넣지 않는다. */
export async function download(url: string, fetcher: typeof fetch = fetch, retryDelayMs = 1000): Promise<Uint8Array> {
  let reason = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, retryDelayMs * 2 ** attempt));
    try {
      const res = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok || !res.body) {
        reason = `HTTP ${res.status}`;
        await res.body?.cancel();
        if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
        continue;
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.length;
        if (size > MAX_BYTES) throw new SyncError('20MB보다 큰 이미지가 있습니다. 줄여서 다시 올려 주세요.');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if (error instanceof SyncError) throw error;
      reason = '연결 실패';
    }
  }
  throw new SyncError(`이미지를 내려받지 못했습니다(${reason}). 글 전체를 보류합니다.`);
}

export interface PreparedImage { name: string; data?: Uint8Array }

/**
 * 위치 정보(EXIF) 같은 메타데이터를 지우고 너무 큰 이미지는 줄인다.
 * 이름은 원본 내용으로 정하므로 원본이 같으면 파일도 커밋도 바뀌지 않는다.
 */
export async function prepareImage(raw: Uint8Array, exists: (name: string) => boolean): Promise<PreparedImage | undefined> {
  const type = sniff(raw);
  if (!type) return;
  const name = `${createHash('sha256').update(raw).digest('hex').slice(0, 16)}.${type}`;
  if (exists(name)) return { name };
  try {
    const image = sharp(raw, { animated: type === 'gif' || type === 'webp' })
      .autoOrient()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true });
    const data = await { png: () => image.png(), jpg: () => image.jpeg({ quality: 90 }), webp: () => image.webp({ quality: 90 }), gif: () => image.gif() }[type]().toBuffer();
    return { name, data };
  } catch {
    throw new SyncError('이미지 파일이 손상되어 읽을 수 없습니다. Notion에서 다시 올려 주세요.');
  }
}
