/* ============================================================
 * 裁剪：去掉正文容器以外的部分
 *
 * 容器外只留首段到末段之间模型选中的文字、脚注，和文章封面图。
 * 容器里原样保留，交给 clean.js 清理。
 * ============================================================ */
import { isSameTitle } from './facts.js'

const LEAVES = 'p,h1,h2,h3,h4,h5,h6,pre,blockquote,figure,table'
const COVER_WIDTH = 300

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

/* ---------- 封面图：夹在标题和正文之间，或替代文字就是标题，或就是网页声明的分享图 ---------- */
const stem = url => (url ?? '').split(/[?#]/)[0].split('/').pop().replace(/\.\w+$/, '')

function createCoverTest(doc, container, title) {
  const shared = stem(doc.querySelector('meta[property="og:image"]')?.content)
  const heading = [...doc.querySelectorAll('h1')].find(h1 => isSameTitle(h1.textContent, title))
  const isBefore = (a, b) => Boolean(a.compareDocumentPosition(b) & 4)
  return img => {
    const isLarge = Number.parseInt(img.dataset.wxShown, 10) >= COVER_WIDTH
    if (!isLarge || !isBefore(img, container)) return false
    return heading && isBefore(heading, img) || isSameTitle(img.alt, title) || stem(img.src).length > 8 && stem(img.src) === shared
  }
}

function trimOutside(root, { container, isWanted, isKeptText }) {
  for (const child of [...root.childNodes]) {
    if (child === container) continue
    if (child.nodeType !== 1) { if (!isKeptText.has(child)) child.remove(); continue }
    if (!isWanted.has(child)) child.remove()
    else if (!child.matches(LEAVES) || child.contains(container)) trimOutside(child, { container, isWanted, isKeptText })
  }
}

export function prune(doc, located, { notes, title }) {
  const { container } = located
  const { kept, trimmed } = choosePieces(located)
  const isKeptText = new Set(kept.flatMap(piece => piece.nodes.map(({ node }) => node)))
  const isCover = createCoverTest(doc, container, title)
  const covers = [...doc.querySelectorAll('img')].filter(img => !container.contains(img) && isCover(img)).slice(0, 1)

  const isWanted = new Set()
  const want = node => { for (let el = node; el && !isWanted.has(el); el = el.parentElement) isWanted.add(el) }
  for (const node of [container, ...covers, ...notes.items.keys()]) want(node)
  for (const item of notes.items.keys()) item.querySelectorAll('*').forEach(el => isWanted.add(el))
  for (const node of isKeptText) want(node.parentElement)
  for (const item of notes.items.keys()) {
    const walker = doc.createTreeWalker(item, 4)
    while (walker.nextNode()) isKeptText.add(walker.currentNode)
  }
  if (container !== doc.body) trimOutside(doc.body, { container, isWanted, isKeptText })
  return { trimmed }
}
