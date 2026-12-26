const form = document.querySelector<HTMLFormElement>('form.filter')!;
const note = document.querySelector('#filter-note')!;
const selects = [...form.querySelectorAll('select')];
const rows = [...document.querySelectorAll<HTMLElement>('li[data-year]')];
const units = [...document.querySelectorAll<HTMLElement>('.unit')];

function apply() {
  const want = Object.fromEntries(selects.map((s) => [s.name, s.value]));
  for (const row of rows) {
    const types: string[] = JSON.parse(row.dataset['types'] ?? '[]');
    row.hidden = Boolean(
      (want['year'] && row.dataset['year'] !== want['year'])
      || (want['industry'] && row.dataset['industry'] !== want['industry'])
      || (want['type'] && !types.includes(want['type'])));
  }
  for (const unit of units) unit.hidden = !unit.querySelector('li:not([hidden])');
  const shown = rows.filter((row) => !row.hidden).length;
  const filtered = selects.some((s) => s.value);
  note.textContent = !filtered ? '' : shown ? `글 ${rows.length}개 중 ${shown}개` : '조건에 맞는 글이 없습니다. 조건을 줄여 보세요.';

  // 고른 조건을 주소에 남겨 그대로 공유하거나 되돌아올 수 있게 한다.
  const query = new URLSearchParams(selects.filter((s) => s.value).map((s) => [s.name, s.value])).toString();
  history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

const params = new URLSearchParams(location.search);
for (const select of selects) {
  const value = params.get(select.name) ?? '';
  if ([...select.options].some((o) => o.value === value)) select.value = value;
}
form.addEventListener('change', apply);
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', () => setTimeout(apply));
apply();
