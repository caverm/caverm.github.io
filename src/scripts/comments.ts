/**
 * giscus 댓글 창을 띄운다. 공식 client.js가 하는 일(주소 만들기, 로그인 값 보관, 높이 맞추기)을 직접 한다.
 * 외부 스크립트를 이 사이트의 권한으로 실행하지 않으려는 것이다. CSP에서도 frame-src만 연다.
 * 참고: https://github.com/giscus/giscus/blob/main/client.ts
 */
const ORIGIN = 'https://giscus.app';
const KEY = 'giscus-session';
const box = document.querySelector<HTMLElement>('.giscus');

if (box) {
  const store = {
    get: () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '""') as string; } catch { return ''; } },
    set: (v: string) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 저장이 막히면 이번 화면에서만 로그인된다. */ } },
    clear: () => { try { localStorage.removeItem(KEY); } catch { /* 저장된 값이 없다. */ } },
  };

  // 로그인하고 돌아오면 주소에 giscus 값이 붙는다. 보관한 뒤 주소에서 지운다.
  const url = new URL(location.href);
  const returned = url.searchParams.get('giscus');
  url.searchParams.delete('giscus');
  url.hash = '';
  if (returned) {
    store.set(returned);
    history.replaceState(null, '', url);
  }

  const theme = () => {
    const chosen = document.documentElement.dataset['theme'];
    return chosen ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  };
  const src = (session: string) => `${ORIGIN}/ko/widget?${new URLSearchParams({
    origin: `${url}#comments`, session, theme: theme(), reactionsEnabled: '1', emitMetadata: '0', inputPosition: 'top',
    repo: box.dataset['repo']!, repoId: box.dataset['repoId']!, category: box.dataset['category']!, categoryId: box.dataset['categoryId']!,
    strict: '1', term: location.pathname.slice(1), backLink: url.href,
    description: document.querySelector<HTMLMetaElement>('meta[name=description]')?.content ?? '',
  })}`;

  const frame = document.createElement('iframe');
  frame.title = '댓글';
  frame.loading = 'lazy';
  frame.allow = 'clipboard-write';
  frame.src = src(returned ?? store.get());
  box.append(frame);

  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== ORIGIN || source !== frame.contentWindow || typeof data !== 'object' || !data?.giscus) return;
    const { resizeHeight, signOut, error } = data.giscus as { resizeHeight?: number; signOut?: boolean; error?: string };
    if (Number.isFinite(resizeHeight)) frame.style.height = `${resizeHeight}px`;
    const expired = /Bad credentials|Invalid state value|State has expired/.test(String(error ?? ''));
    if (signOut || (expired && store.get())) {
      store.clear();
      frame.src = src('');
    }
  });

  const sync = () => frame.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, ORIGIN);
  new MutationObserver(sync).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync);
}
