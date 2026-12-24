/* ============================================================
 * 页面快照 → 文章
 *
 * webxtract 跑两遍：第一遍在整页上认出标题、作者、日期和正文段落，
 * 第二遍把定好的正文区转成 Markdown 和 HTML。JSON 与预览都读这份 HTML。
 * ============================================================ */
import { extract } from 'webxtract'
import { toJson } from './json.js'
import { findRegion } from './region/index.js'
import { squash } from './region/text.js'

const NOT_ARTICLE = { reason: 'not-article', message: '这个页面不像文章，内容可能混有菜单和按钮。' }
const MISMATCH = { reason: 'structure-mismatch', message: '没能把正文对应到页面结构，下面是纯文本，不含图片和表格。' }

const convert = async (html, base) => {
  const { markdown, html: clean, footnotes } = await extract(`<html><body>${html}</body></html>`, { url: base, formats: ['markdown', 'html'] })
  return { markdown, body: new DOMParser().parseFromString(clean, 'text/html').body, footnotes }
}

const paragraphs = text => text.split(/\n+/).filter(line => line.trim())
  .map(line => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('')

async function convertBody(page, original, found, region) {
  if (!region.html && found.isArticle) return { ...await convert(paragraphs(found.bodyText), page.base), fallback: MISMATCH }
  if (!region.html) return { ...await convert(original, page.base), fallback: NOT_ARTICLE }
  return { ...await convert(region.html, page.base), fallback: found.bodyText ? null : NOT_ARTICLE }
}

const escapeTitle = title => title.replace(/[*`]|<(?=[a-z/!])/gi, '\\$&')

export async function buildArticle(page) {
  const original = page.html.replace(/ data-wx-(hidden|shown)="[^"]*"/g, '') // 模型看到的是原样网页
  const found = await extract(original, { url: page.url })
  const region = findRegion(page, found)
  const { markdown, body, footnotes, fallback } = await convertBody(page, original, found, region)
  if (!markdown.trim()) throw new Error('这个页面没有可提取的文字')

  const { isArticle, publishedAt } = found
  const authors = found.authors.filter(name => !/扫一扫|赞赏/.test(name)) // 公众号的赞赏按钮会被认成作者
  const article = { url: page.url, isArticle, title: region.title, authors, publishedAt, fallback, body }
  const count = region.html ? region.removed.length : 0
  return {
    ...article,
    region,
    notice: fallback?.message ?? (count ? `已去掉 ${count} 处按钮、菜单或推荐。` : ''),
    outputs: {
      markdown: `# ${escapeTitle(region.title)}\n\n${markdown.trim()}\n`,
      json: `${JSON.stringify(toJson({ ...article, footnotes, captions: region.captions ?? [] }), null, 2)}\n`,
    },
  }
}

export const describe = ({ authors, publishedAt }) => [authors.join('、'), publishedAt].filter(Boolean).join(' · ')

const EXTENSIONS = { markdown: 'md', json: 'json' }
export const toFilename = (title, format) =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim().slice(0, 80).trim() || '正文'}.${EXTENSIONS[format]}`
