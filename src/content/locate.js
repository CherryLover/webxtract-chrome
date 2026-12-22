/* ============================================================
 * webxtract 的纯文本正文 → 页面 DOM 里的位置
 *
 * 模型只给文字，不给节点。这里把整页文字连成一条长串，
 * 按顺序找回每一段，再求出装着正文的最小容器。
 * ============================================================ */
import { isMeta, isSameTitle } from './facts.js'
import { findRange, isProse, squash, weigh } from './text.js'

const IGNORED = 'script,style,noscript,template,textarea'
const WRAPPERS = new Set('BODY DIV SECTION ARTICLE MAIN CENTER FONT SPAN FORM TABLE TBODY TR TD'.split(' '))
const CORE_SHARE = 0.9 // 子容器装下九成正文才继续往里走
const MATCHED_SHARE = 0.6 // 容器至少装下模型所选文字的六成，防止链接类文章被收得太窄

function indexText(root) {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* 文本节点 */)
  const nodes = []
  const chunks = []
  let length = 0
  while (walker.nextNode()) {
    const text = squash(walker.currentNode.data)
    if (!text || walker.currentNode.parentElement.closest(IGNORED)) continue
    nodes.push({ node: walker.currentNode, order: nodes.length, start: length, end: length += text.length })
    chunks.push(text)
  }
  return { nodes, text: chunks.join('') }
}

// 短句容易撞上远处的同名文字，只允许在附近找
const SHORT = 8
const NEARBY = 4000
function search(text, key, cursor) {
  if (key.length < SHORT) return findRange(text.slice(0, cursor + NEARBY), key, cursor)
  return findRange(text, key, cursor) ?? findRange(text, key)
}

function describePiece(piece, nodes) {
  const linkText = nodes.filter(({ node }) => node.parentElement.closest('a[href]')).map(({ node }) => node.data).join('')
  return { text: piece, nodes, isCore: isProse(piece, linkText) }
}

function matchPieces(bodyText, { nodes, text }) {
  let cursor = 0
  return bodyText.split(/\n+| \| /).filter(squash).map(piece => {
    const range = search(text, squash(piece), cursor)
    if (!range) return describePiece(piece, [])
    cursor = Math.max(cursor, range[1])
    return describePiece(piece, nodes.filter(({ start, end }) => start < range[1] && end > range[0]))
  })
}

/* ---------- 每个元素装了多少文字 ---------- */
function accumulate(pieces) {
  const weights = new Map()
  for (const { node } of new Set(pieces.flatMap(piece => piece.nodes))) {
    for (let el = node.parentElement; el; el = el.parentElement) weights.set(el, (weights.get(el) ?? 0) + weigh(node.data))
  }
  return element => weights.get(element) ?? 0
}

function findContainer(body, pieces) {
  const all = accumulate(pieces)
  const cores = pieces.filter(piece => piece.isCore)
  const core = cores.length ? accumulate(cores) : all
  const enter = el => [...el.children].find(child => WRAPPERS.has(child.tagName) && core(child) >= core(body) * CORE_SHARE)

  let container = body
  for (let next = body; next; next = enter(next)) container = next
  while (container !== body && all(container) < all(body) * MATCHED_SHARE) container = container.parentElement
  return container
}

// 标题、日期行另有去处，不算正文段落
export function locate(doc, bodyText, facts) {
  const index = indexText(doc.body)
  const isKnown = text => isSameTitle(text, facts.title) || isMeta(text, facts)
  const pieces = matchPieces(bodyText, index).map(piece => ({ ...piece, isCore: piece.isCore && !isKnown(piece.text) }))
  return { pieces, container: findContainer(doc.body, pieces), nodes: index.nodes }
}
