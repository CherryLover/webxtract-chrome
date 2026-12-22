/* ============================================================
 * 剪枝后的 DOM → 语法树
 *
 * 语法树是唯一的真相：Markdown 源码和预览都由它生成。
 *   块  heading paragraph figure quote list table code mathBlock rule footnote
 *   行  text strong em del code link image math ref break note
 * ============================================================ */
import { isBacklink } from '../content/notes.js'
import { readCode, readMath } from './code.js'
import { absolute, readImage } from './image.js'
import { mergeInline, textOf, trimInline } from './tree.js'
import { isDataTable, readTable } from './table.js'

const SKIPPED = 'script,style,template,button,input,select,textarea,nav,dialog,rt,rp,.MathJax_Preview,.MathJax,annotation'
const BLOCK = 'p,div,ul,ol,dl,dt,dd,li,table,section,article,main,h1,h2,h3,h4,h5,h6,blockquote,figure,figcaption,pre,hr,form,aside,header,footer,details,summary,address,center,tr,td,th,tbody,fieldset,.katex-display,script[type*="mode=display"]'
const MARKS = { STRONG: 'strong', B: 'strong', EM: 'em', I: 'em', DEL: 'del', S: 'del', STRIKE: 'del' }
const MATH = 'math,.katex,.katex-display,script[type^="math/tex"]'

// 短标题里，锚点文字可能比标题还长，所以按字面认
const ANCHOR = /^\s*(复制链接|copy (section )?link|permalink|link to this (section|heading))\s*$/i

export function parse(root, { base, notes }) {
  const footnotes = []
  const seenImages = new Set([...root.querySelectorAll('img')].filter(img => !img.closest('noscript')).map(img => readImage(img, base)?.url))

  /* ---------------- 行内 ---------------- */
  const inlineAll = node => [...node.childNodes].flatMap(inline)

  function link(element) {
    const children = inlineAll(element)
    const url = absolute(element.getAttribute('href') ?? '', base, ['http:', 'https:', 'mailto:'])
    const isEmpty = !textOf(children).trim() && !children.some(child => child.type === 'image')
    return url && !isEmpty ? [{ type: 'link', url, children }] : children
  }

  function image(element) {
    const result = readImage(element, base)
    const isDuplicate = element.closest('noscript') && seenImages.has(result?.url)
    const isFormula = element.parentElement.querySelector('math')?.getAttribute('alttext') === element.getAttribute('alt')
    return !result || isDuplicate || isFormula && element.hasAttribute('alt') ? [] : [result]
  }

  function media(element) {
    const address = element.getAttribute('src') ?? element.querySelector('source')?.getAttribute('src') ?? ''
    const url = absolute(address, base)
    const isVideo = element.tagName === 'VIDEO' || element.tagName === 'AUDIO' || element.hasAttribute('allowfullscreen')
    return url && isVideo ? [{ type: 'link', url, children: [{ type: 'text', text: element.title || '嵌入媒体' }] }] : []
  }

  // 带文字的才是图表，其余是图标
  function drawing(element) {
    const label = element.getAttribute('aria-label') ?? element.querySelector('title')?.textContent ?? ''
    return element.querySelector('text,foreignObject') ? [{ type: 'note', text: `〔矢量图${label && `：${label.trim()}`}，未收录〕` }] : []
  }

  const INLINE = {
    BR: () => [{ type: 'break' }],
    IMG: image,
    A: link,
    VIDEO: media, AUDIO: media, IFRAME: media,
    SVG: drawing,
    CODE: element => element.textContent.trim() ? [{ type: 'code', value: element.textContent.replace(/\s+/g, ' ').trim() }] : [],
  }

  function inline(node) {
    if (node.nodeType === 3) return [{ type: 'text', text: node.data.replace(/\s+/g, ' ').replace(/[\u200b\ufeff]/g, '') }]
    if (node.nodeType !== 1) return []
    if (node.matches(MATH)) return [readMath(node)].filter(Boolean).map(math => ({ ...math, type: 'math' }))
    if (notes.refs.has(node)) return [{ type: 'ref', id: notes.refs.get(node), label: node.textContent.trim() }]
    if (node.matches(SKIPPED) || node.hasAttribute('hidden') && !node.textContent.trim()) return []
    const name = node.tagName.toUpperCase()
    if (INLINE[name]) return INLINE[name](node)
    const children = inlineAll(node)
    if (MARKS[name]) return [{ type: MARKS[name], children }]
    // 单元格、列表里的多段内容压成一行时，用换行隔开
    return node.matches(BLOCK) ? [{ type: 'break' }, ...children, { type: 'break' }] : children
  }

  /* ---------------- 块 ---------------- */
  // 连续两个 <br> 当作分段
  function paragraphs(nodes) {
    const runs = [[]]
    nodes.forEach((node, i) => {
      const isGap = node.type === 'break' && nodes.slice(i + 1).find(next => next.type !== 'text' || next.text.trim())?.type === 'break'
      isGap ? runs.push([]) : runs.at(-1).push(node)
    })
    return runs.map(run => trimInline(mergeInline(run))).filter(run => run.length).map(children => ({ type: 'paragraph', children }))
  }

  function blocksOf(element) {
    const blocks = []
    let run = []
    const flush = () => { blocks.push(...paragraphs(run)); run = [] }
    for (const child of element.childNodes) {
      const isBlock = child.nodeType === 1 && (child.matches(BLOCK) || Boolean(child.querySelector(BLOCK)) && !child.matches('svg,button,math'))
      if (!isBlock) { run.push(...inline(child)); continue }
      flush()
      blocks.push(...block(child))
    }
    flush()
    return blocks
  }

  function heading(element) {
    const whole = textOf(inlineAll(element)).trim()
    const isMain = node => textOf(node.children).trim().length * 2 >= whole.length
    const isSamePage = node => node.url.split('#')[0] === base.split('#')[0]
    // 「#」「复制链接」这类锚点，和标题后面的「编辑」
    const isCopyLink = node => isSamePage(node) && ANCHOR.test(textOf(node.children)) && !ANCHOR.test(whole)
    const isAnchor = node => node.type === 'link' && isCopyLink(node) || node.type === 'link' && !isMain(node) && (isSamePage(node) || !/[\p{L}\p{N}]/u.test(textOf(node.children)) && !node.children.some(child => child.type === 'image'))
    const children = trimInline(mergeInline(inlineAll(element)
      .filter(node => !isAnchor(node))
      .flatMap(node => node.type === 'break' ? [{ type: 'text', text: ' ' }] : node.type === 'link' && (isSamePage(node) || !isMain(node)) ? node.children : [node])))
    return children.length ? [{ type: 'heading', depth: Number(element.tagName[1]), children }] : []
  }

  function footnote(element) {
    for (const back of [...element.querySelectorAll('a')].filter(isBacklink)) back.remove()
    footnotes.push({ type: 'footnote', id: notes.items.get(element), children: blocksOf(element) })
    return []
  }

  function list(element) {
    const items = [...element.children].flatMap(child => {
      if (notes.items.has(child)) return footnote(child)
      const children = child.matches('ul,ol') ? list(child) : blocksOf(child)
      const checkbox = child.querySelector(':scope > input[type=checkbox], :scope > label > input[type=checkbox]')
      return children.length ? [{ children, checked: checkbox ? checkbox.hasAttribute('checked') : null }] : []
    })
    const isOrdered = element.tagName === 'OL'
    return items.length ? [{ type: 'list', isOrdered, start: Number(element.getAttribute('start') ?? 1) || 1, items }] : []
  }

  function table(element) {
    if (!isDataTable(element)) return blocksOf(element)
    const caption = element.caption ? paragraphs(inlineAll(element.caption)) : []
    return [...caption, readTable(element, cell => trimInline(mergeInline(inlineAll(cell))))]
  }

  // 一张图配一段说明才算图注，其余按普通内容处理
  function figure(element) {
    const caption = element.querySelector('figcaption')
    const note = caption ? trimInline(mergeInline(inlineAll(caption))) : []
    caption?.remove()
    const blocks = blocksOf(element)
    const isSingle = blocks.length === 1 && blocks[0].type === 'paragraph' && !textOf(blocks[0].children.filter(child => child.type !== 'image')).trim()
    if (!note.length) return blocks
    return isSingle && textOf(note).trim() ? [{ type: 'figure', children: blocks[0].children, caption: note }] : [...blocks, { type: 'paragraph', children: note }]
  }

  const quote = element => {
    const children = blocksOf(element)
    return children.length ? [{ type: 'quote', children }] : []
  }

  const BLOCKS = {
    PRE: element => [readCode(element)].filter(Boolean),
    UL: list, OL: list, TABLE: table, BLOCKQUOTE: quote, FIGURE: figure,
    HR: () => [{ type: 'rule' }],
  }

  function block(element) {
    if (element.matches('.katex-display,script[type*="mode=display"]')) return [readMath(element)].filter(Boolean)
    if (element.matches(SKIPPED)) return []
    if (notes.items.has(element)) return footnote(element)
    if (/^H[1-6]$/.test(element.tagName)) return heading(element)
    return (BLOCKS[element.tagName] ?? blocksOf)(element)
  }

  const blocks = blocksOf(root)
  return [...blocks, ...footnotes.filter(note => note.children.length).sort((a, b) => a.id - b.id)]
}
