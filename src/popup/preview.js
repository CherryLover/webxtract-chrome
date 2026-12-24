/* ============================================================
 * webxtract 的 HTML → 预览
 *
 * 那份 HTML 来自网页，不可信。这里只用 createElement 重建名单里的
 * 标签和属性，其余标签只留文字；原 HTML 从不进入弹窗。
 * ============================================================ */
const TAGS = new Set('P H1 H2 H3 H4 H5 H6 HR BR BLOCKQUOTE PRE CODE STRONG EM DEL SUB SUP UL OL LI A IMG TABLE CAPTION THEAD TBODY TFOOT TR TH TD'.split(' '))
const SAFE_URL = /^(https?|mailto):/i

function make(tag, props = {}, children = []) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

function image(node) {
  const url = node.getAttribute('src') ?? ''
  if (!/^https?:/i.test(url)) return node.alt
  const img = make('img', { alt: node.alt, loading: 'lazy', referrerPolicy: 'no-referrer' })
  img.onerror = () => img.replaceWith(make('span', { className: 'missing', textContent: `图片加载失败${node.alt && `：${node.alt}`}`, title: url }))
  img.src = url
  return img
}

const link = (node, children) => SAFE_URL.test(node.getAttribute('href') ?? '')
  ? make('a', { href: node.getAttribute('href'), target: '_blank', rel: 'noopener noreferrer' }, children)
  : make('span', {}, children)

const cell = (node, children) => make(node.tagName, { rowSpan: node.rowSpan, colSpan: node.colSpan }, children)

const SPECIAL = {
  IMG: image, A: link, TH: cell, TD: cell,
  OL: (node, children) => make('ol', { start: node.start }, children),
  PRE: (_, children) => make('pre', { tabIndex: 0 }, children),
  TABLE: (_, children) => make('div', { className: 'table', tabIndex: 0 }, [make('table', {}, children)]),
}

function render(node) {
  if (node.nodeType === 3) return [node.data]
  if (node.nodeType !== 1 || node.matches('script,style')) return []
  const children = [...node.childNodes].flatMap(render)
  if (node.matches('.math')) return [make('code', { className: 'math', textContent: node.textContent.replace(/^\$+|\$+$/g, '').trim() })]
  if (!TAGS.has(node.tagName)) return children
  return [SPECIAL[node.tagName]?.(node, children) ?? make(node.tagName, {}, children)]
}

export const renderPreview = body => [...body.childNodes].flatMap(render)
