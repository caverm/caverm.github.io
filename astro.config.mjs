import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { codeFrame, markdownProcessor } from './src/lib/markdown/index.ts';

export default defineConfig({
  site: 'https://caverm.github.io',
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.endsWith('/search/') })],
  markdown: {
    processor: markdownProcessor(),
    shikiConfig: { themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' }, defaultColor: false, transformers: [codeFrame] },
  },
  // 작은 글꼴과 스크립트를 문서 안에 끼워 넣으면 CSP가 막으므로 항상 파일로 둔다.
  vite: { build: { assetsInlineLimit: 0 } },
  security: {
    // GitHub Pages는 응답 헤더를 바꿀 수 없어 <meta> CSP를 쓴다.
    csp: {
      directives: [
        "default-src 'none'", "img-src 'self'", "font-src 'self'", "connect-src 'self'",
        "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-src https://giscus.app", "object-src 'none'",
      ],
      styleDirective: {
        // 코드 하이라이트가 style 속성을 쓴다. <style>과 스크립트는 해시로만 허용한다.
        resources: [{ resource: "'self'", kind: 'element' }, { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
});
