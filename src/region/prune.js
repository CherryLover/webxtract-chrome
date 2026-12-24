/* ============================================================
 * 裁剪：正文容器以外，只留封面图和标题下面的导语
 * ============================================================ */
import { isSameTitle } from './facts.js'
import { isProse, isVisible, linkTextOf } from './text.js'

const COVER_WIDTH = 300
const isBefore = (a, b) => Boolean(a.compareDocumentPosition(b) & 4) && !a.contains(b)

/* ---------- 封面图：夹在标题和正文之间，或替代文字就是标题，或就是网页声明的分享图 ---------- */
const stem = url => (url ?? '').split(/[?#]/)[0].split('/').pop().replace(/\.\w+$/, '')

function findCover(doc, { container, heading, title }) {
  const shared = stem(doc.querySelector('meta[property="og:image"]')?.content)
  const isShared = img => stem(img.src).length > 8 && stem(img.src) === shared
  return [...doc.images].find(img => Number.parseInt(img.dataset.wxShown, 10) >= COVER_WIDTH && isBefore(img, container)
    && (heading && isBefore(heading, img) || isSameTitle(img.alt, title) || isShared(img)))
}

/* ---------- 导语：标题和正文容器之间的成段文字，模型不一定选中 ---------- */
const findLeads = (doc, { container, heading }) => heading ? [...doc.querySelectorAll('p')].filter(p =>
  isBefore(heading, p) && isBefore(p, container) && !p.closest('nav,aside,footer') && isVisible(p, container) && isProse(p.textContent, linkTextOf(p))) : []

export function prune(doc, container, title) {
  if (container === doc.body) return
  const heading = [...doc.querySelectorAll('h1')].find(h1 => isSameTitle(h1.textContent, title))
  const around = { container, heading, title }
  const cover = findCover(doc, around)
  doc.body.replaceChildren(...[cover, ...findLeads(doc, around), container].filter(Boolean))
}
