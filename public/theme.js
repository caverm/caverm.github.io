// 화면이 그려지기 전에 저장된 밝기를 적용한다. 그래서 <head>에서 바로 실행한다.
document.documentElement.classList.add('js');
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}
