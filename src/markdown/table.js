/* ============================================================
 * <table>：分辨数据表与布局表，并展开成规整的行列
 * ============================================================ */
const MAX_SPAN = 50

const rowsOf = table => [...table.querySelectorAll('tr')].filter(row => row.closest('table') === table)
const cellsOf = row => [...row.children].filter(cell => /^T[DH]$/.test(cell.tagName))

export function isDataTable(table) {
  if (/^(presentation|none)$/.test(table.getAttribute('role') ?? '')) return false
  const rows = rowsOf(table).map(cellsOf).filter(cells => cells.length)
  const cells = rows.flat()
  const hasHeader = cells.some(cell => cell.tagName === 'TH')
  // 代码行号表、嵌套排版表、整篇文章塞在格子里的表，都不是数据
  if (table.querySelector('pre') || !hasHeader && table.querySelector('table')) return false
  if (cells.some(cell => cell.querySelectorAll('p,h1,h2,h3,h4,h5,h6').length > 3)) return false
  if (hasHeader || table.tHead || table.caption) return cells.length > 1
  const isLegacyLayout = table.getAttribute('border') === '0' && table.hasAttribute('cellpadding')
  return !isLegacyLayout && rows.length > 1 && rows.filter(row => row.length > 1).length * 2 > rows.length
}

const spanOf = (cell, name) => Math.min(Math.max(Number.parseInt(cell.getAttribute(name), 10) || 1, 1), MAX_SPAN)

/* ---------- 合并单元格：纵向合并每行重复，横向合并只写一次 ---------- */
export function readTable(table, readCell) {
  const rows = rowsOf(table)
  const grid = rows.map(() => [])
  rows.forEach((row, y) => {
    let x = 0
    for (const cell of cellsOf(row)) {
      while (grid[y][x]) x++
      const content = readCell(cell)
      const [width, height] = [spanOf(cell, 'colspan'), Math.min(spanOf(cell, 'rowspan'), rows.length - y)]
      for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) grid[y + dy][x + dx] = dx ? [] : content
      x += width
    }
  })
  const filled = grid.filter(row => row.length)
  const width = Math.max(...filled.map(row => row.length))
  const even = filled.map(row => Array.from({ length: width }, (_, x) => row[x] ?? []))
  const firstCells = cellsOf(rows.find(row => cellsOf(row).length))
  const hasHeader = firstCells.every(cell => cell.tagName === 'TH') || firstCells[0].parentElement.parentElement.tagName === 'THEAD'
  return { type: 'table', header: hasHeader ? even[0] : even[0].map(() => []), rows: hasHeader ? even.slice(1) : even }
}
