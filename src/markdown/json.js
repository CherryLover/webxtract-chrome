/* ============================================================
 * 语法树 → JSON 内容块（结构见 README「JSON 结构」）
 *
 * 凡是段落类文字都给两份：text 是纯文字，markdown 保留链接和粗斜体。
 * ============================================================ */
import { print, printInline } from './print.js'

export const SCHEMA_VERSION = 1

/* ---------- 文字 ---------- */
const PLAIN = {
  break: () => '\n',
  image: () => '',
  ref: node => `[^${node.id}]`,
}
const plain = nodes => nodes.map(node => PLAIN[node.type]?.(node) ?? node.text ?? node.value ?? plain(node.children)).join('')
const rich = nodes => ({ text: plain(nodes).trim(), markdown: printInline(nodes) })
const orNull = value => value || null

/* ---------- 图片 ---------- */
const isBlank = node => node.type === 'break' || node.type === 'text' && !node.text.trim()
const isPicture = node => node.type === 'image' || node.type === 'link' && node.children.every(child => isBlank(child) || child.type === 'image')
const isGallery = nodes => nodes.some(node => !isBlank(node)) && nodes.every(node => isBlank(node) || isPicture(node))

const toImages = (nodes, link = null) => nodes.flatMap(node =>
  node.type === 'image' ? [{ type: 'image', url: node.url, alt: orNull(node.alt), caption: null, link }]
    : toImages(node.children ?? [], node.type === 'link' ? node.url : link))

/* ---------- 块 ---------- */
function toItem({ children, checked }) {
  const [first, ...rest] = children
  const hasText = first?.type === 'paragraph' && !isGallery(first.children)
  return { ...rich(hasText ? first.children : []), checked, content: toContent(hasText ? rest : children) }
}

const BLOCKS = {
  heading: node => [{ type: 'heading', level: node.depth, ...rich(node.children) }],
  paragraph: node => isGallery(node.children) ? toImages(node.children) : [{ type: 'paragraph', ...rich(node.children) }],
  figure: node => toImages(node.children).map(image => ({ ...image, caption: orNull(plain(node.caption).trim()) })),
  list: node => [{ type: 'list', ordered: node.isOrdered, start: node.isOrdered ? node.start : null, items: node.items.map(toItem) }],
  quote: node => [{ type: 'quote', content: toContent(node.children) }],
  code: node => [{ type: 'code', language: orNull(node.language), text: node.value }],
  table: node => [{
    type: 'table',
    headers: node.header.some(cell => cell.length) ? node.header.map(cell => plain(cell).trim()) : [],
    rows: node.rows.map(row => row.map(cell => plain(cell).trim())),
    markdown: print([node]),
  }],
  mathBlock: node => [{ type: 'math', text: node.value }],
  rule: () => [{ type: 'divider' }],
  footnote: node => [{ type: 'footnote', id: node.id, content: toContent(node.children) }],
}

const toContent = blocks => blocks.flatMap(block => BLOCKS[block.type](block))

/* ---------- 全部图片：段落和表格里的小图也算上 ---------- */
function allImages(blocks) {
  return blocks.flatMap(block => {
    if (block.type === 'figure') return BLOCKS.figure(block)
    if (block.type === 'table') return [...block.header, ...block.rows.flat()].flatMap(cell => toImages(cell))
    if (block.type === 'list') return block.items.flatMap(item => allImages(item.children))
    if (block.type === 'quote' || block.type === 'footnote') return allImages(block.children)
    return toImages(block.children ?? [])
  }).map(({ type, ...image }) => image)
}

export const toJson = ({ url, title, authors, publishedAt, isArticle, fallback, blocks }) => ({
  schemaVersion: SCHEMA_VERSION,
  url,
  title,
  authors,
  publishedAt,
  isArticle,
  fallback,
  content: toContent(blocks),
  images: allImages(blocks),
})
