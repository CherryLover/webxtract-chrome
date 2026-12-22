/* ============================================================
 * 页面快照 + webxtract 结果 → { title, blocks, markdown, notice }
 * ============================================================ */
import { locate } from './content/locate.js'
import { findNotes } from './content/notes.js'
import { prune } from './content/prune.js'
import { findRange, squash } from './content/text.js'
import { parse } from './markdown/parse.js'
import { print } from './markdown/print.js'
import { textOf } from './markdown/tree.js'

const MAX_MISSING = 0.1

/* ---------- 纯文本 → 语法树 ---------- */
const plainBlocks = text => text.split(/\n{2,}/).filter(part => part.trim()).map(part => ({
  type: 'paragraph',
  children: part.trim().split('\n').flatMap((line, i) => [...(i ? [{ type: 'break' }] : []), { type: 'text', text: line }]),
}))

/* ---------- 解析成惰性文档：脚本不执行，图片不加载 ---------- */
function openPage({ html, images }) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const elements = [...doc.querySelectorAll('img')].filter(img => !img.closest('noscript'))
  if (elements.length === images.length) elements.forEach((img, i) => { [img.dataset.width, img.dataset.height] = images[i] })
  return doc
}

function convert(page, title, bodyText) {
  const doc = openPage(page)
  const located = locate(doc, bodyText)
  const notes = findNotes(doc, located.container)
  const { trimmed } = prune(doc, located, notes, title)
  return { blocks: parse(doc.body, { base: page.base, notes }), trimmed, pieces: located.pieces }
}

/* ---------- 模型选中的正文段落，必须都能在结果里找到 ---------- */
// 段落会被公式、角标打断，所以按文本节点逐个核对，而不是比整段
const FOUND_SHARE = 0.8
function isPresent({ text, nodes }, output) {
  if (!nodes.length) return Boolean(findRange(output, squash(text)))
  const size = list => list.reduce((sum, { node }) => sum + squash(node.data).length, 0)
  return size(nodes.filter(({ node }) => output.includes(squash(node.data)))) >= size(nodes) * FOUND_SHARE
}

function findMissing({ blocks, pieces }, title) {
  const text = squash(textOf(blocks))
  const cores = pieces.filter(piece => piece.isCore && squash(piece.text) !== squash(title))
  const missing = cores.filter(piece => !isPresent(piece, text)).map(piece => piece.text)
  const size = list => list.join('').length
  return { missing, share: size(missing) / Math.max(1, size(cores.map(piece => piece.text))) }
}

function structured(page, title, bodyText) {
  const result = convert(page, title, bodyText)
  const { missing, share } = findMissing(result, title)
  if (share > MAX_MISSING || !result.blocks.length) {
    return { blocks: plainBlocks(bodyText), notice: '没能把正文对应到页面结构，下面是纯文本，不含图片和表格。' }
  }
  const notices = [
    missing.length && `有 ${missing.length} 段没找到原位置，已附在文末。`,
    result.trimmed && `已略去正文区外的 ${result.trimmed} 条短文字，多为菜单或推荐。`,
  ]
  return { blocks: [...result.blocks, ...plainBlocks(missing.join('\n\n'))], notice: notices.filter(Boolean).join('') }
}

/* ---------- 复制、下载、「原文」用的都是这一份 ---------- */
export const describe = ({ authors, publishedAt }) => [authors.join('、'), publishedAt].filter(Boolean).join(' · ')

const paragraph = (...children) => ({ type: 'paragraph', children })
const header = article => [
  { type: 'heading', depth: 1, children: [{ type: 'text', text: article.title }] },
  ...(describe(article) ? [paragraph({ type: 'text', text: describe(article) })] : []),
  paragraph({ type: 'text', text: '原文：' }, { type: 'link', url: article.url, children: [{ type: 'text', text: article.url }] }),
]

export function buildArticle(page, { title: found, authors, publishedAt, bodyText }) {
  const title = (found || page.title || page.url).replace(/\s+/g, ' ').trim()
  const body = bodyText
    ? structured(page, title, bodyText)
    : { blocks: plainBlocks(page.text), notice: '这个页面不像文章，下面是整页文字，可能混有菜单和按钮。' }
  if (!body.blocks.length) throw new Error('这个页面没有可提取的文字')
  const article = { url: page.url, title, authors, publishedAt, ...body }
  return { ...article, markdown: `${print([...header(article), ...body.blocks])}\n` }
}

export const toFilename = title =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim().slice(0, 80).trim() || '正文'}.md`
