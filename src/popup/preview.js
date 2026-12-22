/* ============================================================
 * 语法树 → 预览
 *
 * 只用 createElement 和 textContent 逐个建节点，网页里的 HTML
 * 从不进入弹窗。链接和图片地址在解析时已限定为 http(s) / mailto。
 * ============================================================ */
function make(tag, props = {}, children = []) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

function image({ url, alt }) {
  const img = make('img', { alt, loading: 'lazy', referrerPolicy: 'no-referrer' })
  img.onerror = () => img.replaceWith(make('span', { className: 'missing', textContent: `图片加载失败${alt && `：${alt}`}`, title: url }))
  img.src = url
  return img
}

const all = nodes => nodes.map(render)
const cells = (tag, row) => make('tr', {}, row.map(cell => make(tag, {}, all(cell))))
const item = ({ children, checked }) =>
  make('li', {}, [...(checked === null ? [] : [make('input', { type: 'checkbox', checked, disabled: true })]), ...all(children)])

const RENDER = {
  text: node => document.createTextNode(node.text),
  note: node => make('span', { className: 'missing', textContent: node.text }),
  break: () => make('br'),
  strong: node => make('strong', {}, all(node.children)),
  em: node => make('em', {}, all(node.children)),
  del: node => make('del', {}, all(node.children)),
  // 行内代码与代码块同名，靠有没有 language 区分
  code: node => 'language' in node ? make('pre', { tabIndex: 0 }, [make('code', { textContent: node.value })]) : make('code', { textContent: node.value }),
  math: node => make('code', { className: 'math', textContent: node.value }),
  mathBlock: node => make('pre', { className: 'math', textContent: node.value }),
  link: node => make('a', { href: node.url, target: '_blank', rel: 'noopener noreferrer' }, all(node.children)),
  image,
  ref: node => make('sup', { textContent: node.id }),
  heading: node => make(`h${node.depth}`, {}, all(node.children)),
  paragraph: node => make('p', {}, all(node.children)),
  figure: node => make('figure', {}, [...all(node.children), make('figcaption', {}, all(node.caption))]),
  quote: node => make('blockquote', {}, all(node.children)),
  list: node => make(node.isOrdered ? 'ol' : 'ul', node.isOrdered ? { start: node.start } : {}, node.items.map(item)),
  table: node => make('div', { className: 'table', tabIndex: 0 }, [make('table', {}, [
    make('thead', {}, node.header.some(cell => cell.length) ? [cells('th', node.header)] : []),
    make('tbody', {}, node.rows.map(row => cells('td', row))),
  ])]),
  rule: () => make('hr'),
  footnote: node => make('div', { className: 'footnote' }, [make('sup', { textContent: node.id }), ...all(node.children)]),
}

const render = node => RENDER[node.type](node)

export const renderPreview = blocks => all(blocks)
