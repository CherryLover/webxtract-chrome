/* ============================================================
 * 页面快照 + webxtract 结果 → 文章
 *
 * 语法树 blocks 是唯一的真相，Markdown、JSON、预览都由它生成。
 * ============================================================ */
import { clean } from './content/clean.js'
import { tidyControls } from './content/controls.js'
import { cleanTitle } from './content/facts.js'
import { locate } from './content/locate.js'
import { findNotes } from './content/notes.js'
import { prune } from './content/prune.js'
import { findRange, squash } from './content/text.js'
import { toJson } from './markdown/json.js'
import { parse } from './markdown/parse.js'
import { print } from './markdown/print.js'
import { textOf } from './markdown/tree.js'

const MAX_MISSING = 0.1

/* ---------- 纯文本 → 语法树 ---------- */
const plainBlocks = text => text.split(/\n{2,}/).filter(part => part.trim()).map(part => ({
  type: 'paragraph',
  children: part.trim().split('\n').flatMap((line, i) => [...(i ? [{ type: 'break' }] : []), { type: 'text', text: line }]),
}))

/* ---------- 页面结构 → 语法树 ---------- */
function convert(doc, page, facts, bodyText) {
  doc.querySelectorAll('style,template,script:not([type^="math/tex"])').forEach(element => element.remove())
  const located = locate(doc, bodyText, facts)
  const panels = tidyControls(doc)
  const { container } = located
  const notes = findNotes(doc, container)
  const { trimmed } = prune(doc, located, { notes, title: facts.title })
  const cores = located.pieces.filter(piece => piece.isCore)
  const nodesOf = pieces => pieces.flatMap(piece => piece.nodes).sort((a, b) => a.order - b.order).map(({ node }) => node).filter(node => node.isConnected)
  const removed = clean(doc, { cores: nodesOf(cores), chosen: nodesOf(located.pieces), panels: [...panels], notes: [...notes.items.keys()], facts, base: page.base, container })
  return { blocks: parse(doc.body, { base: page.base, notes }), trimmed, removed, cores }
}

/* ---------- 模型选中的正文段落，必须都能在结果里找到 ---------- */
// 段落会被公式、角标打断，所以按文本节点逐个核对，而不是比整段
const FOUND_SHARE = 0.8
function isPresent({ text, nodes }, output) {
  if (!nodes.length) return Boolean(findRange(output, squash(text)))
  const size = list => list.reduce((sum, { node }) => sum + squash(node.data).length, 0)
  return size(nodes.filter(({ node }) => output.includes(squash(node.data)))) >= size(nodes) * FOUND_SHARE
}

function findMissing({ blocks, cores }) {
  const output = squash(textOf(blocks))
  const missing = cores.filter(piece => !isPresent(piece, output)).map(piece => piece.text)
  const size = list => list.join('').length
  return { missing, share: size(missing) / Math.max(1, size(cores.map(piece => piece.text))) }
}

/* ---------- 三种结果：正常、对不上结构、不是文章 ---------- */
const withFallback = (text, reason, message) => ({ blocks: plainBlocks(text), fallback: { reason, message }, notice: message, removed: [] })

function structured(doc, page, facts, bodyText) {
  const result = convert(doc, page, facts, bodyText)
  const { missing, share } = findMissing(result)
  if (share > MAX_MISSING || !result.blocks.length) {
    return withFallback(bodyText, 'structure-mismatch', '没能把正文对应到页面结构，下面是纯文本，不含图片和表格。')
  }
  const count = result.trimmed + result.removed.length
  const notices = [
    missing.length && `有 ${missing.length} 段没找到原位置，已附在文末。`,
    count && `已去掉 ${count} 处按钮、菜单或推荐。`,
  ]
  const blocks = [...result.blocks, ...plainBlocks(missing.join('\n\n'))]
  return { blocks, fallback: null, notice: notices.filter(Boolean).join(''), removed: result.removed }
}

export const describe = ({ authors, publishedAt }) => [authors.join('、'), publishedAt].filter(Boolean).join(' · ')

export function buildArticle(page, { isArticle, title: found, authors, publishedAt, bodyText }) {
  // 惰性文档：脚本不执行，图片不加载
  const doc = new DOMParser().parseFromString(page.html, 'text/html')
  const title = cleanTitle(doc, (found || page.title || page.url).replace(/\s+/g, ' ').trim())
  const facts = { title, authors, publishedAt }
  const body = bodyText
    ? structured(doc, page, facts, bodyText)
    : withFallback(page.text, 'not-article', '这个页面不像文章，下面是整页文字，可能混有菜单和按钮。')
  if (!body.blocks.length) throw new Error('这个页面没有可提取的文字')

  const article = { url: page.url, isArticle, ...facts, ...body }
  const heading = { type: 'heading', depth: 1, children: [{ type: 'text', text: title }] }
  return {
    ...article,
    outputs: {
      markdown: `${print([heading, ...body.blocks])}\n`,
      json: `${JSON.stringify(toJson(article), null, 2)}\n`,
    },
  }
}

const EXTENSIONS = { markdown: 'md', json: 'json' }
export const toFilename = (title, format) =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim().slice(0, 80).trim() || '正文'}.${EXTENSIONS[format]}`
