/* ============================================================
 * 剪枝：把页面修剪到只剩正文
 *
 *   容器内  模型选中的全留；没选中的，图片、表格、代码、标题、
 *           脚注和成段文字也留，菜单、按钮、推荐链接去掉
 *   容器外  只留首段到末段之间模型选中的文字，和标题下的头图
 * ============================================================ */
import { isDataTable } from '../markdown/table.js'
import { isProse, linkTextOf, squash, weigh } from './text.js'

const CONTROLS = 'nav,button,input,select,textarea,script,style,template,dialog,[role=navigation],[role=button],[role=dialog]'
const MEDIA = 'img,picture,figure,video,iframe,math,script[type^="math/tex"],svg,pre,code'
const BLOCKS = 'p,div,ul,ol,dl,table,section,article,h1,h2,h3,h4,h5,h6,blockquote,figure,pre,form,aside,header,footer'
const HEADINGS = 'h1,h2,h3,h4,h5,h6'
const LEAVES = `p,${HEADINGS},pre,ul,ol,dl,blockquote,figure`
const HERO_WIDTH = 300

/* ---------- 模型选中的段落，去掉正文区首尾之外的 ---------- */
function choosePieces({ pieces, container, nodes }) {
  const inside = nodes.filter(({ node }) => container.contains(node)).map(({ order }) => order)
  const cores = pieces.filter(piece => piece.isCore).flatMap(piece => piece.nodes.map(({ order }) => order))
  const orders = [...inside, ...cores]
  const first = orders.reduce((a, b) => Math.min(a, b), Infinity)
  const last = orders.reduce((a, b) => Math.max(a, b), -1)
  const located = pieces.filter(piece => piece.nodes.length)
  const kept = located.filter(piece => piece.nodes.some(({ order }) => order >= first && order <= last))
  return { kept, trimmed: located.length - kept.length }
}

function ancestorsOf(pieces) {
  const elements = new Set()
  for (const { node } of pieces.flatMap(piece => piece.nodes)) {
    for (let el = node.parentElement; el && !elements.has(el); el = el.parentElement) elements.add(el)
  }
  return elements
}

/* ---------- 模型没选中的内容，是否仍属于正文 ---------- */
function isWorthKeeping(element) {
  if (element.matches(MEDIA) || element.matches(HEADINGS) || element.matches('hr')) return true
  if (element.matches('table')) return isDataTable(element)
  const linkText = linkTextOf(element)
  const mostlyLinks = squash(linkText) && weigh(linkText) * 2 >= weigh(element.textContent)
  if (mostlyLinks) return false
  return isProse(element.textContent, linkText) || Boolean(element.querySelector(MEDIA))
}

const isHero = (element, container) =>
  Number(element.dataset?.width) >= HERO_WIDTH &&
  Boolean(element.compareDocumentPosition(container) & 4 /* 在容器之前 */) &&
  Boolean(element.ownerDocument.querySelector('h1')?.compareDocumentPosition(element) & 4 /* 在标题之后 */)

function createJudge({ container, chosen, notes }) {
  const noteItems = [...notes.items.keys()]
  const holdsNote = element => noteItems.some(item => element.contains(item) || item.contains(element))
  const isInside = element => container.contains(element)

  function judgeChosen(element) {
    const isWhole = element.matches(LEAVES) || element.matches('table') && isDataTable(element)
    const isOuterList = element.matches('ul,ol,dl') && !isInside(element)
    return isWhole && !isOuterList && !element.contains(container) ? 'keep' : 'descend'
  }

  function judgeOther(element) {
    if (element.contains(container) || holdsNote(element)) return element.matches('li') ? 'keep' : 'descend'
    // 「点击放大」的图片常包在按钮里
    if (element.matches(CONTROLS) && !element.matches('script[type^="math/tex"]')) {
      return isInside(element) && element.matches('button,[role=button]') && element.querySelector('img') ? 'keep' : 'drop'
    }
    if (!isInside(element)) return isHero(element, container) ? 'keep' : element.querySelector('img') ? 'descend' : 'drop'
    if (element.matches('ul,ol,dl,noscript') || !element.querySelector(BLOCKS) || element.matches(LEAVES)) {
      return element.matches('noscript') || isWorthKeeping(element) ? 'keep' : 'drop'
    }
    return element.matches('table') && isDataTable(element) ? 'keep' : 'descend'
  }

  return element => chosen.has(element) ? judgeChosen(element) : judgeOther(element)
}

/* ---------- 执行 ---------- */
function trimTree(root, judge, isKeptText) {
  for (const child of [...root.childNodes]) {
    if (child.nodeType === 1) {
      const verdict = judge(child)
      if (verdict === 'drop') child.remove()
      if (verdict === 'descend') trimTree(child, judge, isKeptText)
    } else if (!isKeptText(child)) child.remove()
  }
}

// 「相关文章」之类的标题，下面的内容被剪掉后就不该留着
function dropEmptyHeadings(doc, chosen) {
  const level = heading => Number(heading.tagName[1])
  const headings = [...doc.querySelectorAll(HEADINGS)]
  headings.forEach((heading, i) => { heading.dataset.order = i })
  for (const heading of headings.reverse()) {
    const next = [...doc.querySelectorAll(HEADINGS)].find(other => Number(other.dataset.order) > Number(heading.dataset.order))
    const range = doc.createRange()
    range.setStartAfter(heading)
    next ? range.setEndBefore(next) : range.setEndAfter(doc.body.lastChild)
    const between = range.cloneContents()
    const isEmpty = !squash(between.textContent) && !between.querySelector(MEDIA)
    if (isEmpty && !chosen.has(heading) && !(next && level(next) > level(heading))) heading.remove()
  }
}

// 标题另外显示，正文开头不再重复；页面上的标题常带后缀，八成相同就算
const TITLE_SHARE = 0.8
function dropTitle(doc, title) {
  const key = squash(title)
  const isTitle = heading => {
    const text = squash(heading.textContent)
    const same = [...key].findIndex((char, i) => char !== text[i])
    return text && (same < 0 ? key.length : same) >= Math.max(key.length, text.length) * TITLE_SHARE
  }
  const heading = [...doc.querySelectorAll('h1,h2')].find(isTitle)
  heading?.remove()
}

export function prune(doc, located, notes, title) {
  const { container } = located
  const { kept, trimmed } = choosePieces(located)
  const keptText = new Set(kept.flatMap(piece => piece.nodes.map(({ node }) => node)))
  const chosen = ancestorsOf(kept)
  trimTree(doc.body, createJudge({ container, chosen, notes }), node => keptText.has(node) || container.contains(node))
  dropTitle(doc, title)
  dropEmptyHeadings(doc, chosen)
  return { trimmed, cores: kept.filter(piece => piece.isCore) }
}
