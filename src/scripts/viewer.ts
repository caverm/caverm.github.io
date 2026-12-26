// 본문 이미지를 누르면 크게 보여 준다. <dialog>가 Esc 닫기와 초점 되돌리기를 맡는다.
const MIN_WIDTH = 320; // 이보다 작은 이미지는 키워도 같은 크기다.
const images = [...document.querySelectorAll<HTMLImageElement>('.prose img')]
  .filter((img) => !img.closest('a, button') && Number(img.getAttribute('width') ?? MIN_WIDTH + 1) > MIN_WIDTH);

if (images.length) {
  const button = (label: string) => Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  const dialog = document.createElement('dialog');
  dialog.className = 'viewer';
  dialog.setAttribute('aria-label', '이미지 크게 보기');
  const bar = document.createElement('div');
  bar.className = 'viewer-bar';
  const size = button('원래 크기');
  const close = button('닫기');
  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.tabIndex = 0;
  const big = document.createElement('img');
  bar.append(size, close);
  stage.append(big);
  dialog.append(bar, stage);
  document.body.append(dialog);

  const fit = (on: boolean) => {
    stage.classList.toggle('actual', !on);
    size.textContent = on ? '원래 크기' : '화면에 맞추기';
  };
  const open = (img: HTMLImageElement) => {
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    const width = Number(img.getAttribute('width')) || img.naturalWidth;
    big.width = width;
    big.height = Number(img.getAttribute('height')) || img.naturalHeight;
    fit(true);
    dialog.showModal();
    // 화면보다 큰 이미지에만 원래 크기 버튼이 필요하다.
    size.hidden = big.clientWidth >= width; // big.width는 화면에 그려진 너비라 비교에 쓸 수 없다.
    close.focus();
  };
  size.addEventListener('click', () => fit(stage.classList.contains('actual')));
  close.addEventListener('click', () => dialog.close());
  stage.addEventListener('click', (e) => { if (e.target === stage) dialog.close(); });

  for (const img of images) {
    const opener = button('');
    opener.className = 'zoom';
    opener.setAttribute('aria-label', img.alt ? `${img.alt} 크게 보기` : '이미지 크게 보기');
    img.replaceWith(opener);
    opener.append(img);
    opener.addEventListener('click', () => open(img));
  }
}
