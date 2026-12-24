/* ============================================================
 * webxtract 的 HTML → JSON 内容块（结构见 README「JSON 结构」）
 *
 * 段落类文字给两份：text 是纯文字，markdown 保留链接和粗斜体。
 * ============================================================ */
import { squash } from './region/text.js'

export const SCHEMA_VERSION = 1

/* ---------- 行内文字 ---------- */
const PLAIN = { BR: () => '\n', IMG: () => '' }
const RICH = {
  BR: () => '  \n',
  IMG: node => `![${escape(node.alt)}](${node.getAttribute('src')})`,
  A: (node, inner) => `[${inner}](${node.getAttribute('href')})`,
  STRONG: (_, inner) => `**${inner}**`,
  EM: (_, inner) => `*${inner}*`,
  DEL: (_, inner) => `~~${inner}~~`,
  CODE: node => `\`${node.textContent}\``,
}
const escape = text => text.replace(/[\\`*_[\]<]/g, '\\$&')

function read(node, isRich) {
  if (node.nodeType === 3) return isRich ? escape(node.data.replace(/\s+/g, ' ')) : node.data.replace(/\s+/g, ' ')
  if (node.nodeType !== 1) return ''
  if (node.matches('sup') && node.querySelector('a[href^="#fn-"]')) return `[^${node.textContent}]`
  if (node.matches('.math')) return isRich ? node.textContent : node.textContent.replace(/^\$+|\$+$/g, '')
  const inner = [...node.childNodes].map(child => read(child, isRich)).join('')
  return (isRich ? RICH : PLAIN)[node.tagName]?.(node, inner) ?? inner
}
const textOf = (nodes, isRich = false) => nodes.map(node => read(node, isRich)).join('').trim()
const both = nodes => ({ text: textOf(nodes), markdown: textOf(nodes, true) })

/* ---------- 图片 ---------- */
const toImage = img => ({ type: 'image', url: img.getAttribute('src'), alt: img.alt || null, caption: null, link: img.closest('a')?.getAttribute('href') ?? null })
const imagesIn = nodes => nodes.flatMap(node => node.nodeType !== 1 ? [] : node.matches('img') ? [node] : [...node.querySelectorAll('img')])

/* ---------- 表格：横向合并的单元格，后面几格留空，列数不变 ---------- */
const toGrid = table => [...table.rows].map(row => [...row.cells].flatMap(cell => [cell, ...Array(cell.colSpan - 1).fill(null)]))

function toTable(table) {
  const cells = isRich => toGrid(table).map(row => row.map(cell => cell ? textOf([...cell.childNodes], isRich) : ''))
  const hasHeader = Boolean(table.tHead)
  const line = row => `| ${row.map(text => text.replace(/\|/g, '\\|').replace(/ *\n/g, '<br>')).join(' | ')} |`
  const rich = cells(true)
  const head = hasHeader ? rich.shift() : rich[0].map(() => '')
  const [headers, rows] = hasHeader ? [cells(false)[0], cells(false).slice(1)] : [[], cells(false)]
  return { type: 'table', headers, rows, markdown: [line(head), line(head.map(() => '---')), ...rich.map(line)].join('\n') }
}

/* ---------- 块 ---------- */
function toParagraph(nodes) {
  const block = both(nodes)
  if (/^\$\$[^$]+\$\$$/.test(block.markdown)) return [{ type: 'math', text: block.text.trim() }]
  if (!block.text) return imagesIn(nodes).map(toImage)
  return [{ type: 'paragraph', ...block }]
}

function toItem(li) {
  const [first, ...rest] = toContent(li)
  const hasText = first?.type === 'paragraph'
  const { text, markdown } = hasText ? first : { text: '', markdown: '' }
  return { text, markdown, checked: { '☑': true, '☐': false }[text[0]] ?? null, content: hasText ? rest : [first, ...rest].filter(Boolean) }
}

const toList = list => [{ type: 'list', ordered: list.matches('ol'), start: list.matches('ol') ? list.start : null, items: [...list.children].map(toItem) }]
const toHeading = heading => [{ type: 'heading', level: Number(heading.tagName[1]), ...both([...heading.childNodes]) }]

const BLOCKS = {
  P: element => toParagraph([...element.childNodes]),
  UL: toList, OL: toList,
  H1: toHeading, H2: toHeading, H3: toHeading, H4: toHeading, H5: toHeading, H6: toHeading,
  BLOCKQUOTE: element => [{ type: 'quote', content: toContent(element) }],
  PRE: element => [{ type: 'code', language: element.firstElementChild?.className.replace('language-', '').toLowerCase() || null, text: element.textContent.replace(/\n$/, '') }],
  TABLE: element => [toTable(element)],
  HR: () => [{ type: 'divider' }],
  SECTION: () => [], // 脚注另有出处
}

function toContent(parent) {
  const content = []
  let run = []
  const flush = () => { if (run.length) content.push(...toParagraph(run)); run = [] }
  for (const node of parent.childNodes) {
    const block = BLOCKS[node.tagName]
    if (!block) { run.push(node); continue }
    flush()
    content.push(...block(node))
  }
  flush()
  return content
}

// 上游把图注写成图片后面的一段，这里放回 caption
const withCaptions = (content, captions) => content.filter((block, i) => {
  const image = content[i - 1]
  const isCaption = image?.type === 'image' && block.type === 'paragraph' && captions.includes(squash(block.text))
  if (isCaption) image.caption = block.text
  return !isCaption
})

export function toJson({ url, title, authors, publishedAt, isArticle, fallback, body, footnotes, captions }) {
  const content = withCaptions(toContent(body), captions)
  const captioned = new Map(content.filter(block => block.caption).map(block => [block.url, block.caption]))
  return {
    schemaVersion: SCHEMA_VERSION, url, title, authors, publishedAt, isArticle, fallback,
    content: [...content, ...footnotes.map(({ number, text, markdown }) => ({ type: 'footnote', id: number, content: [{ type: 'paragraph', text, markdown }] }))],
    images: [...body.querySelectorAll('img')].map(toImage).map(({ type, ...image }) => ({ ...image, caption: captioned.get(image.url) ?? null })),
  }
}
