/**
 * На телефоне таблицы с классом `stack` показываются карточками: каждая строка — блок,
 * каждая ячейка — «подпись: значение». Подпись берётся из заголовка колонки (data-label),
 * чтобы не дублировать её в разметке каждой страницы. Стили — в index.css.
 */
function label(table: HTMLTableElement) {
  const head = table.tHead?.rows[0]
  if (!head) return
  const names: string[] = []
  for (const th of Array.from(head.cells)) {
    const text = th.textContent?.trim() ?? ''
    for (let i = 0; i < th.colSpan; i++) names.push(text)
  }
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let col = 0
      for (const cell of Array.from(row.cells)) {
        const name = cell.colSpan > 1 ? '' : (names[col] ?? '')
        if (cell.dataset.label !== name) cell.dataset.label = name
        col += cell.colSpan
      }
    }
  }
}

export function startStackedTables() {
  let queued = false
  const run = () => {
    queued = false
    document.querySelectorAll<HTMLTableElement>('table.stack').forEach(label)
  }
  new MutationObserver(() => {
    if (queued) return
    queued = true
    requestAnimationFrame(run)
  }).observe(document.body, { childList: true, subtree: true, characterData: true })
  run()
}
