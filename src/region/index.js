/* ============================================================
 * 正文区：网页快照 + 模型选中的文字 → 一段干净的 HTML
 *
 * 只决定「哪些内容是正文」。怎么写成 Markdown 由 webxtract 负责。
 * ============================================================ */
import { adapt, openButtons } from './adapt.js'
import { clean } from './clean.js'
import { cleanTitle } from './facts.js'
import { locate } from './locate.js'
import { prune } from './prune.js'
import { squash } from './text.js'

const captionsOf = doc => [...doc.querySelectorAll('figure figcaption')].map(el => squash(el.textContent)).filter(Boolean)

// 一段成段文字都没有时返回 html: null，由调用方改用整页
export function findRegion(page, found) {
  // 惰性文档：脚本不执行，图片不加载
  const doc = new DOMParser().parseFromString(page.html, 'text/html')
  const title = cleanTitle(doc, (found.title || page.title || page.url).replace(/\s+/g, ' ').trim())
  doc.querySelectorAll('style,template,script:not([type^="math/tex"])').forEach(element => element.remove())
  const { pieces, container } = locate(doc, found.bodyText)
  const cores = pieces.filter(piece => piece.isCore)
  if (!cores.length) return { title, html: null }

  openButtons(doc)
  prune(doc, container, title)
  const nodesOf = list => list.flatMap(piece => piece.nodes).sort((a, b) => a.order - b.order).map(({ node }) => node).filter(node => node.isConnected)
  const removed = clean(doc, { cores: nodesOf(cores), chosen: nodesOf(pieces), title, base: page.base })
  const captions = captionsOf(doc)
  adapt(doc, page.base)
  return { title, html: doc.body.innerHTML, captions, removed }
}
