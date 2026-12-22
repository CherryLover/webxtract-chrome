/* ============================================================
 * 测试共用：把一段正文包进网页，走完整流程
 * ============================================================ */
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { marked } from 'marked'
import { extract } from 'webxtract'
import { buildArticle } from '../src/article.js'

const { window } = new JSDOM('')
globalThis.DOMParser = window.DOMParser
globalThis.document = window.document

export const url = 'https://example.org/blog/post'
export const title = '为什么要批量写入'
export const prose = '我们的爬虫以前每次只写一行，现在一次请求发送五百行，数据库的压力小了很多，整体速度也快了不少。'
const filler = Array.from({ length: 8 }, (_, i) => `<p>第 ${i} 段。${prose}</p>`).join('')

/* ---------- inner 在正文中间，lead / tail 在正文首尾 ---------- */
const wrap = (inner, { lead = '', tail = '', head = '' }) => `<html><head><title>${title}</title>${head}</head><body>
  <nav><a href="/">首页</a><a href="/all">全部文章</a></nav>
  <article>${lead}<h1>${title}</h1>${filler}${inner}${filler.replaceAll('第', '后')}${tail}</article>
  <footer><a href="/about">关于</a></footer></body></html>`

export async function run(inner, around = {}) {
  const html = wrap(inner, around)
  const result = await extract(html, { url })
  assert.ok(result.bodyText, '样本应被判定为文章')
  const article = buildArticle({ url, base: url, title: '', html, text: '' }, result)
  assert.equal(article.fallback, null, '样本不该退回纯文本')
  const { markdown } = article.outputs
  const dom = new JSDOM(marked.parse(markdown)).window.document
  const all = (selector, read = el => el.textContent) => [...dom.querySelectorAll(selector)].map(read)
  return { ...article, markdown, json: JSON.parse(article.outputs.json), dom, all }
}
