/** `npm run sync`의 시작점. 토큰은 환경 변수로만 받는다. */
import fs from 'node:fs';
import { createNotionApi, explain } from './client.ts';
import { sync } from './sync.ts';

const ci = Boolean(process.env['GITHUB_ACTIONS']);
const lines: string[] = [];
// 제목에 든 줄바꿈이나 `::`가 GitHub Actions 명령으로 해석되지 않게 한다.
const safe = (m: string) => m.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const plain = (m: string) => m.replace(/[\r\n]+/g, ' ');
const log = {
  info: (m: string) => console.log(`• ${plain(m)}`),
  warn: (m: string) => { console.log(ci ? `::warning::${safe(m)}` : `⚠ ${plain(m)}`); lines.push(`- ⚠️ ${plain(m)}`); },
  error: (m: string) => { console.log(ci ? `::error::${safe(m)}` : `✖ ${plain(m)}`); lines.push(`- ❌ ${plain(m)}`); },
};
const append = (key: string, text: string) => { const file = process.env[key]; if (file) fs.appendFileSync(file, `${text}\n`); };

const token = process.env['NOTION_TOKEN'];
const dataSourceId = process.env['NOTION_DATA_SOURCE_ID'];
try {
  if (!token || !dataSourceId) {
    log.error('NOTION_TOKEN(Secret)과 NOTION_DATA_SOURCE_ID(Variable)를 먼저 등록하세요.');
    process.exitCode = 1;
  } else {
    const result = await sync({
      api: createNotionApi({ token, dataSourceId }),
      root: process.cwd(),
      allowMassDelete: process.env['ALLOW_MASS_DELETE'] === 'true',
      log,
    });
    const summary = `새로 쓰거나 고침 ${result.written.length}, 그대로 ${result.unchanged.length}, 내림 ${result.removed.length}, 실패 ${result.failed.length}, 경고 ${result.warnings}`;
    log.info(summary);
    for (const [name, slugs] of [['고침', result.written], ['내림', result.removed]] as const) if (slugs.length) log.info(`${name}: ${slugs.join(', ')}`);
    append('GITHUB_OUTPUT', `failed=${result.failed.length}`);
    lines.unshift(`**${summary}**`, '');
  }
} catch (error) {
  log.error(`동기화를 멈췄습니다. 사이트의 글은 그대로입니다. ${explain(error)}`);
  process.exitCode = 1;
}
append('GITHUB_STEP_SUMMARY', `## Notion 동기화\n\n${lines.join('\n')}`);
