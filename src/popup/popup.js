/* ============================================================
 * 弹窗：打开即提取、即复制；「原文 / 预览」只是同一份结果的两种看法
 * ============================================================ */
import { describe, toFilename } from '../article.js'
import { readArticle } from '../page.js'
import { renderPreview } from './preview.js'

const $ = id => document.getElementById(id)
const tabs = [...document.querySelectorAll('[role=tab]')]

function setStatus(text, tone) {
  $('status').textContent = text
  $('status').dataset.tone = tone
}

async function copy(text) {
  await navigator.clipboard.writeText(text).then(
    () => setStatus(`已复制 Markdown，共 ${[...text].length.toLocaleString()} 字符`, 'ok'),
    () => setStatus('没能写入剪贴板，请点「复制 Markdown」', 'error'),
  )
}

function download({ title, markdown }) {
  const href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown' }))
  Object.assign(document.createElement('a'), { href, download: toFilename(title) }).click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

/* ---------- 标签 ---------- */
function select(chosen) {
  for (const tab of tabs) {
    const isChosen = tab === chosen
    tab.ariaSelected = String(isChosen)
    tab.tabIndex = isChosen ? 0 : -1
    $(tab.getAttribute('aria-controls')).hidden = !isChosen
  }
}

function moveTab(event) {
  const target = { ArrowLeft: -1, ArrowRight: 1, Home: -tabs.length, End: tabs.length }[event.key]
  if (!target) return
  event.preventDefault()
  const index = tabs.indexOf(event.currentTarget)
  const next = Math.abs(target) === 1 ? (index + target + tabs.length) % tabs.length : target < 0 ? 0 : tabs.length - 1
  tabs[next].focus()
  tabs[next].click()
}

/* ---------- 渲染 ---------- */
function show(article) {
  $('title').textContent = article.title
  $('meta').textContent = describe(article)
  $('notice').textContent = article.notice
  $('source').textContent = article.markdown
  $('copy').onclick = () => copy(article.markdown)
  $('download').onclick = () => download(article)
  // 预览里的图片会联网，所以切过去才建，且只建一次
  $('tab-preview').addEventListener('click', () => $('preview').append(...renderPreview(article.blocks)), { once: true })
  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', moveTab)
  }
  $('article').hidden = false
}

function showError({ message, cause }) {
  setStatus(message, 'error')
  $('detail').textContent = cause?.message ?? ''
}

try {
  const article = await readArticle()
  show(article)
  await copy(article.markdown)
} catch (error) {
  showError(error)
}
