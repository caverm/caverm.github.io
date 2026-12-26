const root = document.documentElement;

// 화면 밝기: 고르기 전에는 기기 설정을 따른다.
const button = document.querySelector<HTMLButtonElement>('.theme');
if (button) {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);
  const label = () => { button.textContent = isDark() ? '밝게' : '어둡게'; };
  label();
  system.addEventListener('change', label);
  button.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* 저장이 막혀도 이번 화면에는 적용된다. */ }
    label();
  });
}

// 코드 복사
const notice = document.querySelector('#status');
for (const copy of document.querySelectorAll<HTMLButtonElement>('.copy')) {
  copy.addEventListener('click', async () => {
    const code = copy.closest('.code')?.querySelector('pre')?.textContent ?? '';
    let result = '복사됨';
    try { await navigator.clipboard.writeText(code); } catch { result = '복사 실패'; }
    copy.textContent = result;
    if (notice) notice.textContent = result;
    setTimeout(() => { copy.textContent = '복사'; if (notice) notice.textContent = ''; }, 1500);
  });
}

// 목차에서 지금 읽는 절을 표시한다.
const links = [...document.querySelectorAll<HTMLAnchorElement>('.toc a')];
if (links.length) {
  const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  const mark = () => {
    let now = 0;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top < 140) now = i; });
    links.forEach((a, i) => { if (i === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}

export {};
