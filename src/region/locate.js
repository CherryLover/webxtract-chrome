/* ============================================================
 * webxtract 的纯文本正文 → 页面 DOM 里的位置
 *
 * 模型只给文字，不给节点。这里把整页文字连成一条长串，
 * 按顺序找回每一段，再求出装着正文的最小容器。
 * ============================================================ */
import { findRange, isProse, isVisible, linkTextOf, squash, weigh } from './text.js'

const IGNORED = 'script,style,noscript,template,textarea'
const WRAPPERS = new Set('BODY DIV SECTION ARTICLE MAIN CENTER FONT SPAN FORM TABLE TBODY TR TD'.split(' '))
const CORE_SHARE = 0.9 // 子容器装下九成正文才继续往里走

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

function describePiece(piece, nodes) {
  const linkText = nodes.filter(({ node }) => node.parentElement.closest('a[href]')).map(({ node }) => node.data).join('')
  return { text: piece, nodes, isCore: isProse(piece, linkText) }
}

function matchPieces(bodyText, { nodes, text }) {
  let cursor = 0
  return bodyText.split(/\n+| \| /).filter(squash).map(piece => {
    const range = findRange(text, squash(piece), cursor) ?? findRange(text, squash(piece))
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
  const core = accumulate(pieces.filter(piece => piece.isCore))
  const enter = el => [...el.children].find(child => WRAPPERS.has(child.tagName) && core(child) >= core(body) * CORE_SHARE)

  let container = body
  for (let next = body; next; next = enter(next)) container = next
  return container
}

// 模型一段都没选中时，退而求其次：成段文字最多的那个元素
function guessPieces(doc, { nodes }) {
  const prose = [...doc.querySelectorAll('p')].filter(p => isVisible(p) && isProse(p.textContent, linkTextOf(p)))
  const groups = [...new Set(prose.map(p => p.parentElement))].map(parent => prose.filter(p => p.parentElement === parent))
  const size = group => weigh(group.map(p => p.textContent).join(''))
  const largest = groups.sort((a, b) => size(b) - size(a))[0] ?? []
  return largest.map(p => ({ text: p.textContent, nodes: nodes.filter(({ node }) => p.contains(node)), isCore: true }))
}

export function locate(doc, bodyText) {
  const index = indexText(doc.body)
  const pieces = bodyText ? matchPieces(bodyText, index) : guessPieces(doc, index)
  const container = findContainer(doc.body, pieces)
  // 看不见的摘要排在合集目录前面，会让目录看起来像夹在正文中间
  for (const piece of pieces) piece.isCore &&= piece.nodes.every(({ node }) => isVisible(node.parentElement, container))
  return { pieces, container }
}
