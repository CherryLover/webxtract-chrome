/* ============================================================
 * 清理：在正文容器里去掉杂项
 *
 * 成段正文永远不动。其余元素自上而下判断，整块符合判据就删，
 * 否则往里看。每次删除都记下理由和文字。
 * ============================================================ */
import { HEADINGS, MEDIA, createJudge, editLinkOf, isRelatedTitle } from './clutter.js'
import { isProse, linkTextOf, squash, weigh } from './text.js'

const ATOMS = `p,${HEADINGS},pre,ul,ol,dl,blockquote,figure,math,svg`
const NOTES = '[role=doc-endnotes],[class*=footnote]'
const ICON = 64 // 显示宽度不超过它的图是头像或图标
const MIN_LINKED = 80

/* ---------- 位置：全文节点编号一次，之后只比大小 ---------- */
function numberNodes(root) {
  const order = new Map()
  const walker = root.ownerDocument.createTreeWalker(root, 5 /* 元素和文本 */)
  while (walker.nextNode()) order.set(walker.currentNode, order.size)
  return order
}

function withAncestors(nodes) {
  const all = new Set()
  for (const node of nodes) for (let el = node; el && !all.has(el); el = el.parentNode) all.add(el)
  return all
}

export function clean(doc, { cores, chosen, title, base }) {
  const removed = []
  const order = numberNodes(doc.body)
  const holdsCore = withAncestors(cores)

  function drop(element, reason) {
    removed.push({ reason, text: element.textContent.replace(/\s+/g, ' ').trim() })
    element.remove()
  }

  const placeAround = nodes => {
    const orders = nodes.filter(node => node.isConnected).map(node => order.get(node)).sort((a, b) => a - b)
    const [first, last] = [orders[0] ?? -1, orders.at(-1) ?? Infinity]
    return element => order.get(element) < first ? 'lead' : order.get(element) > last ? 'tail' : 'middle'
  }

  /* ---------- 小节标题旁的「[编辑]」 ---------- */
  function dropEditLinks() {
    for (const link of doc.querySelectorAll('a[href]')) {
      const block = link.isConnected && editLinkOf(link)
      if (block && !holdsCore.has(block)) drop(block, '编辑链接')
    }
  }

  /* ---------- 看不见的短文字。折叠起来的正文也看不见，所以成段文字、图片、代码都留下 ---------- */
  function dropHidden() {
    for (const element of doc.querySelectorAll('[data-wx-hidden]')) {
      const hasContent = element.matches(`${MEDIA},script`) || element.querySelector(`${MEDIA},table,script`)
      const isTopmost = element.isConnected && !element.parentElement.closest('[data-wx-hidden]')
      if (!isTopmost || hasContent || holdsCore.has(element) || isProse(element.textContent, linkTextOf(element))) continue
      drop(element, '隐藏文字')
    }
  }

  /* ---------- 「相关文章」：标题连同下面的链接 ---------- */
  function dropRelated() {
    for (const title of doc.querySelectorAll(`${HEADINGS},p,div,strong,b,span`)) {
      if (!title.isConnected || !isRelatedTitle(title)) continue
      let block = title
      while (block.parentElement !== doc.body && squash(block.parentElement.textContent) === squash(title.textContent)) block = block.parentElement
      const followers = []
      for (let next = block.nextElementSibling; next && !next.matches(HEADINGS); next = next.nextElementSibling) followers.push(next)
      const weightOf = read => followers.reduce((sum, el) => sum + weigh(read(el)), 0)
      const links = weightOf(linkTextOf)
      if (!links || links * 2 < weightOf(el => el.textContent) || followers.some(el => holdsCore.has(el))) continue
      for (const element of [block, ...followers]) drop(element, '相关文章')
    }
  }

  /* ---------- 自上而下逐块判断 ---------- */
  // 自己带着文字的元素是一句话，不能拆开删
  const hasOwnText = element => [...element.childNodes].some(node => node.nodeType === 3 && squash(node.data))
  function sweep(parent, judge) {
    for (const child of [...parent.children]) {
      const reason = holdsCore.has(child) ? null : judge(child)
      if (reason) drop(child, reason)
      else if (!child.matches(ATOMS) && !hasOwnText(child)) sweep(child, judge)
    }
  }

  /* ---------- 模型没选中、又在正文首尾之外的零碎 ---------- */
  function dropLoose() {
    // 首尾带链接的一两句话多半是推广，不能拿来当正文的边界
    const isSolid = element => isProse(element.textContent, linkTextOf(element)) && !(linkTextOf(element) && weigh(element.textContent) < MIN_LINKED)
    const isNote = node => (node.parentElement ?? node).closest(NOTES)
    const placeOf = placeAround([...chosen, ...[...doc.querySelectorAll('p,li,blockquote')].filter(isSolid)].filter(node => !isNote(node)))
    const holdsChosen = withAncestors(chosen.filter(node => node.isConnected))
    const isIcon = node => node.matches('img') && Number.parseInt(node.dataset.wxShown, 10) <= ICON
    sweep(doc.body, element => {
      if (holdsChosen.has(element) || placeOf(element) === 'middle' || element.matches(`${HEADINGS},ul,ol,dl`)) return null
      if (element.querySelector(`${HEADINGS},p,div,section,ul,ol,table,pre`) || isSolid(element)) return null
      const media = [...element.querySelectorAll(MEDIA), ...(element.matches(MEDIA) ? [element] : [])]
      return media.every(isIcon) && (media.length || squash(element.textContent)) ? '首尾零碎' : null
    })
  }

  dropEditLinks()
  dropHidden()
  dropRelated()
  sweep(doc.body, createJudge({ title, base, placeOf: placeAround(cores) }))
  dropLoose()
  return removed
}
