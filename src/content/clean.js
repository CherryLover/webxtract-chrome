/* ============================================================
 * 清理：在正文容器里去掉杂项
 *
 * 成段正文、脚注、折叠面板永远不动。其余元素自上而下判断，
 * 整块符合判据就删，否则往里看。每次删除都记下理由和文字。
 * ============================================================ */
import { HEADINGS, MEDIA, createJudge, editLinkOf, isRelatedTitle } from './clutter.js'
import { isProse, linkShareOf, linkTextOf, squash, weigh } from './text.js'

const ATOMS = `p,${HEADINGS},pre,ul,ol,dl,blockquote,figure,math,svg`
const ICON = 64 // 显示宽度不超过它的图是头像或图标
const MIN_LINKED = 80
const level = heading => Number(heading.tagName[1])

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

/* ---------- 标题到下一个标题之间有没有内容 ---------- */
function hasContentBelow(headings, i) {
  const range = headings[i].ownerDocument.createRange()
  range.setStartAfter(headings[i])
  headings[i + 1] ? range.setEndBefore(headings[i + 1]) : range.setEndAfter(headings[i].ownerDocument.body.lastChild)
  const between = range.cloneContents()
  return Boolean(squash(between.textContent) || between.querySelector(MEDIA))
}

export function clean(doc, { cores, chosen, panels, notes, facts, base, container }) {
  const removed = []
  const protect = [...panels, ...notes]
  const order = numberNodes(doc.body)
  const holdsCore = withAncestors(cores)
  const holdsSafe = withAncestors(protect)
  const isFixed = element => holdsCore.has(element) || holdsSafe.has(element) || protect.some(node => node.contains(element))
  const headingsNow = () => [...doc.querySelectorAll(HEADINGS)]
  const headings = headingsNow()
  const wasFull = new Set(headings.filter((_, i) => hasContentBelow(headings, i)))

  function drop(element, reason) {
    removed.push({ reason, text: element.textContent.replace(/\s+/g, ' ').trim() })
    element.remove()
  }

  // 删掉推荐列表后，同一小块里剩下的「日榜 周榜」也没有意义了
  function dropBlock(element, reason) {
    const parent = element.parentElement
    drop(element, reason)
    const isLeftover = reason === '末尾的站内推荐' && !isFixed(parent) && weigh(parent.textContent) < MIN_LINKED / 2 && !parent.querySelector(MEDIA)
    if (isLeftover) drop(parent, reason)
  }

  const placeAround = nodes => {
    const orders = nodes.filter(node => node.isConnected).map(node => order.get(node))
    const [first, last] = [orders[0] ?? -1, orders.at(-1) ?? Infinity]
    return element => order.get(element) < first ? 'lead' : order.get(element) > last ? 'tail' : 'middle'
  }

  /* ---------- 小节标题旁的「[编辑]」 ---------- */
  function dropEditLinks() {
    for (const link of doc.querySelectorAll('a[href]')) {
      const block = link.isConnected && editLinkOf(link)
      if (block && !isFixed(block)) drop(block, '编辑链接')
    }
  }

  /* ---------- 看不见的短文字 ---------- */
  // 折叠起来的正文也看不见，所以成段文字、图片、代码、面板都留下
  function dropHidden() {
    if (container.closest('[data-wx-hidden]')) return
    for (const element of doc.querySelectorAll('[data-wx-hidden]')) {
      const isTopmost = element.isConnected && !element.parentElement.closest('[data-wx-hidden]')
      if (!isTopmost || element.matches('script,noscript,br') || element.closest('table,details,math,svg,.katex,[role=tabpanel]')) continue
      const images = [...element.querySelectorAll('img'), ...(element.matches('img') ? [element] : [])]
      const hasPicture = images.some(img => !(Number.parseInt(img.dataset.wxSize, 10) < 100))
      const hasContent = hasPicture || element.matches('pre,math') || element.querySelector('pre,table,math,[role=tabpanel],script[type^="math/tex"]')
      const isFoldedItem = element.matches('li') && element.parentElement.querySelector(':scope > li:not([data-wx-hidden])') && linkShareOf(element) < 0.5
      if (hasContent || isFoldedItem || isFixed(element) || isProse(element.textContent, linkTextOf(element))) continue
      drop(element, '隐藏文字')
    }
  }

  /* ---------- 「相关文章」：标题连同下面的链接 ---------- */
  function dropRelated() {
    for (const title of doc.querySelectorAll(`${HEADINGS},p,div,strong,b,span`)) {
      if (!title.isConnected || title.textContent.length > 60 || !isRelatedTitle(title)) continue
      let block = title
      while (block.parentElement !== doc.body && squash(block.parentElement.textContent) === squash(title.textContent)) block = block.parentElement
      const followers = []
      for (let next = block.nextElementSibling; next && !next.matches(HEADINGS); next = next.nextElementSibling) followers.push(next)
      const links = followers.reduce((sum, el) => sum + weigh(linkTextOf(el)), 0)
      const all = followers.reduce((sum, el) => sum + weigh(el.textContent), 0)
      if (!links || links * 2 < all || followers.some(isFixed)) continue
      for (const element of [block, ...followers]) drop(element, '相关文章')
    }
  }

  /* ---------- 自上而下逐块判断 ---------- */
  // 自己带着文字的元素是一句话，不能拆开删
  const hasOwnText = element => [...element.childNodes].some(node => node.nodeType === 3 && squash(node.data))
  function sweep(parent, judge) {
    for (const child of [...parent.children]) {
      const reason = isFixed(child) ? null : judge(child)
      if (reason) dropBlock(child, reason)
      else if (!child.matches(ATOMS) && !hasOwnText(child)) sweep(child, judge)
    }
  }

  function dropClutter() {
    const placeOf = placeAround(cores)
    const lastCore = order.get(cores.at(-1))
    // 正文之后又起了新标题，说明是独立的一节，不当作推荐
    const isUnderOwnHeading = element => [...element.querySelectorAll(HEADINGS), ...headings.filter(heading =>
      heading.isConnected && order.get(heading) > lastCore && order.get(heading) < order.get(element))].some(heading => !isRelatedTitle(heading))
    sweep(doc.body, createJudge({ facts, base, proseWeight: weigh(cores.map(node => node.data).join('')), placeOf, isUnderOwnHeading }))
  }

  /* ---------- 模型没选中、又在正文首尾之外的零碎 ---------- */
  function dropLoose() {
    const isNote = node => notes.some(note => note.contains(node))
    // 首尾带链接的一两句话多半是推广，不能拿来当正文的边界
    const isSolid = element => isProse(element.textContent, linkTextOf(element)) && !(linkTextOf(element) && weigh(element.textContent) < MIN_LINKED)
    const prose = [...doc.querySelectorAll('p,li,blockquote')].filter(element => isSolid(element) && !isNote(element))
    const placeOf = placeAround([...chosen.filter(node => !isNote(node)), ...prose].sort((a, b) => order.get(a) - order.get(b)))
    const holdsChosen = withAncestors(chosen.filter(node => node.isConnected))
    const isIcon = img => Number.parseInt(img.dataset.wxShown, 10) <= ICON
    sweep(doc.body, element => {
      if (holdsChosen.has(element) || placeOf(element) === 'middle' || element.matches(`${HEADINGS},ul,ol,dl`)) return null
      if (element.querySelector(`${HEADINGS},p,div,section,ul,ol,table,pre`) || isSolid(element)) return null
      const media = [...element.querySelectorAll(MEDIA), ...(element.matches(MEDIA) ? [element] : [])]
      const isPlain = media.every(node => node.matches('img') && isIcon(node))
      return isPlain && (media.length || squash(element.textContent)) ? '首尾零碎' : null
    })
  }

  // 只删因为清理才变空的标题：本来就空的可能是正文里的短标题
  function dropEmptyHeadings() {
    for (let i = headingsNow().length - 1; i >= 0; i--) {
      const now = headingsNow()
      const leadsDeeper = now[i + 1] && level(now[i + 1]) > level(now[i])
      if (wasFull.has(now[i]) && !leadsDeeper && !isFixed(now[i]) && !hasContentBelow(now, i)) drop(now[i], '空标题')
    }
  }

  dropEditLinks()
  dropHidden()
  dropRelated()
  dropClutter()
  dropLoose()
  dropEmptyHeadings()
  return removed
}
