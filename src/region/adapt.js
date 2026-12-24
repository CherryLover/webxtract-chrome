/* ============================================================
 * 正文区交给 webxtract 转换之前，绕开它会丢内容的几条规则
 * ============================================================ */
import { pointsHere, squash, weigh } from './text.js'

const ICON = 'a svg,svg:not(:has(text)):not([aria-label])'
const LAZY = ['data-actualsrc', 'data-original-src', 'data-lazyload', 'data-lazy', 'data-echo', 'data-url'] // 上游不认的懒加载属性
const ANCHOR = /^\s*(#|¶|§|🔗|复制链接|copy (section )?link|permalink|link to this (section|heading))\s*$/i

/* ---------- 上游会删掉所有按钮，其中两种装着正文：折叠面板的标题、点击放大的图片 ---------- */
const HEADING = 'h1,h2,h3,h4,h5,h6,dt,summary'
const TOGGLE = /^(展开|收起|显示|隐藏|更多|查看|阅读|全文|全部|菜单|目录|show|hide|expand|collapse|read|view|see|more|less|all|menu|toggle|open|close|navigation|contents|the|full|article)+$/i

const isPanelTitle = button => weigh(button.textContent) >= 6 && !TOGGLE.test(squash(button.textContent))
  && !button.closest('nav,[role=navigation],[role=menu],[role=tablist],body > header')
  && (button.closest(HEADING) || button.matches('[aria-expanded]:not([aria-haspopup])'))

export function openButtons(doc) {
  doc.querySelectorAll('img[role]').forEach(img => img.removeAttribute('role')) // 图片自己就是按钮
  for (const button of doc.querySelectorAll('button,[role=button]')) {
    const heading = button.closest(HEADING)
    if (!isPanelTitle(button)) { button.replaceWith(...button.querySelectorAll('img')); continue }
    const panel = doc.getElementById(button.getAttribute('aria-controls')) ?? (heading ?? button).nextElementSibling
    for (const element of [panel, ...panel?.querySelectorAll('[data-wx-hidden]') ?? []]) element?.removeAttribute('data-wx-hidden') // 收起的答案也是正文
    const title = doc.createElement(heading ? 'span' : 'p')
    title.append(...button.childNodes)
    button.replaceWith(title)
  }
}

/* ---------- 纵向合并的单元格：每一行都写上内容，否则 Markdown 里是空的 ---------- */
function fillRows(table) {
  const grid = [...table.rows].map(() => [])
  ;[...table.rows].forEach((row, y) => {
    for (const cell of row.cells) {
      const x = Array.from(grid[y], Boolean).concat(false).indexOf(false)
      const rows = grid.slice(y, y + cell.rowSpan)
      for (const line of rows) for (let dx = 0; dx < cell.colSpan; dx++) line[x + dx] = cell
    }
  })
  ;[...table.rows].forEach((row, y) => row.replaceChildren(...[...new Set(grid[y])].filter(Boolean).map(cell => {
    const copy = cell.cloneNode(true)
    copy.removeAttribute('rowspan')
    return copy
  })))
}

/* ---------- **易用性：**易于 不会显示成加粗：标记内侧是标点、外侧紧贴文字时，补一个空格 ---------- */
const WORD = /[^\s\p{P}\p{S}]/u
const SYMBOL = /[\p{P}\p{S}]/u
function spaceMarks(mark) {
  const text = [...mark.textContent.trim()]
  const before = [...mark.previousSibling?.textContent ?? ''].at(-1) ?? ''
  const after = [...mark.nextSibling?.textContent ?? ''][0] ?? ''
  if (SYMBOL.test(text.at(-1) ?? '') && WORD.test(after)) mark.after(' ')
  if (SYMBOL.test(text[0] ?? '') && WORD.test(before)) mark.before(' ')
}

export function adapt(doc, base) {
  new Set([...doc.querySelectorAll('[rowspan]:not([rowspan="1"])')].map(cell => cell.closest('table'))).forEach(table => table && fillRows(table))
  doc.querySelectorAll('strong,b,em,i,del,s').forEach(spaceMarks)
  // 标题里的锚点：「复制链接」去掉，指向本页的标题文字留下（上游会整条删掉）
  for (const link of [...doc.querySelectorAll(':is(h1,h2,h3,h4,h5,h6) a[href]')].filter(link => pointsHere(link, base))) {
    const isAnchor = ANCHOR.test(link.textContent) && link.textContent.trim() !== link.closest('h1,h2,h3,h4,h5,h6').textContent.trim()
    isAnchor ? link.remove() : link.replaceWith(...link.childNodes)
  }
  // 标题已经单独给出，剩下的第一个 h1 会被误当成标题删掉
  for (const h1 of doc.querySelectorAll('h1')) {
    const h2 = doc.createElement('h2')
    h2.append(...h1.childNodes)
    h1.replaceWith(h2)
  }
  // 四项以上、每项都有外链的短列表会被当成推荐删掉。它只认 http 开头，前面加个空格就不算
  for (const link of doc.querySelectorAll('ul a[href^="http"]')) link.setAttribute('href', ` ${link.getAttribute('href')}`)
  doc.querySelectorAll(ICON).forEach(icon => icon.remove()) // 链接里的图标会把链接语法断成几行
  for (const box of doc.querySelectorAll('li input[type=checkbox]')) box.replaceWith(box.hasAttribute('checked') ? '☑ ' : '☐ ')
  for (const img of doc.querySelectorAll('img')) {
    const lazy = LAZY.map(name => img.getAttribute(name)).find(Boolean)
    if (lazy) img.setAttribute('data-src', lazy)
    if (img.matches('[width="1"],[height="1"]')) img.remove() // 跟踪像素
  }
}
