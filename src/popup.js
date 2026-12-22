/* ============================================================
 * 弹窗：打开即提取、即复制
 * ============================================================ */
import { describe, toFilename, toMarkdown } from './markdown.js'
import { readArticle } from './page.js'

const $ = id => document.getElementById(id)

function setStatus(text, tone) {
  $('status').textContent = text
  $('status').dataset.tone = tone
}

async function copy(text) {
  await navigator.clipboard.writeText(text).then(
    () => setStatus(`已复制 ${[...text].length.toLocaleString()} 字`, 'ok'),
    () => setStatus('没能写入剪贴板，请点「复制正文」', 'error'),
  )
}

function download(article) {
  const href = URL.createObjectURL(new Blob([toMarkdown(article)], { type: 'text/markdown' }))
  Object.assign(document.createElement('a'), { href, download: toFilename(article.title) }).click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

function render(article) {
  $('title').textContent = article.title
  $('meta').textContent = describe(article)
  $('body').textContent = article.body
  $('notice').hidden = !article.isFallback
  $('copy').onclick = () => copy(article.body)
  $('download').onclick = () => download(article)
  $('article').hidden = false
}

function renderError({ message, cause }) {
  setStatus(message, 'error')
  $('detail').textContent = cause?.message ?? ''
}

try {
  const article = await readArticle()
  render(article)
  await copy(article.body)
} catch (error) {
  renderError(error)
}
