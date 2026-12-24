/* ============================================================
 * 弹窗：打开即提取、即复制
 *
 * 「原文 / 预览」是两种看法，「Markdown / JSON」是两种输出，
 * 都来自同一次提取，切换时不会重新读网页。
 * ============================================================ */
import { buildArticle, describe, toFilename } from '../article.js'
import { readPage } from '../page.js'
import { setUpAccess } from './access.js'
import { renderPreview } from './preview.js'

const $ = id => document.getElementById(id)
const tabs = [...document.querySelectorAll('[role=tab]')]
const formats = [...document.querySelectorAll('[name=format]')]

const FORMATS = {
  markdown: { label: 'Markdown', mime: 'text/markdown', download: '下载 .md' },
  json: { label: 'JSON', mime: 'application/json', download: '下载 .json' },
}

/* ---------- 格式：记在扩展自己的 localStorage ---------- */
const savedFormat = () => localStorage.getItem('format') === 'json' ? 'json' : 'markdown'

function setStatus(text, tone) {
  $('status').textContent = text
  $('status').dataset.tone = tone
}

async function copy({ outputs }, format) {
  const text = outputs[format]
  const { label } = FORMATS[format]
  await navigator.clipboard.writeText(text).then(
    () => setStatus(`已复制 ${label}，共 ${[...text].length.toLocaleString()} 字符`, 'ok'),
    () => setStatus(`没能写入剪贴板，请点「复制 ${label}」`, 'error'),
  )
}

function download({ title, outputs }, format) {
  const href = URL.createObjectURL(new Blob([outputs[format]], { type: FORMATS[format].mime }))
  Object.assign(document.createElement('a'), { href, download: toFilename(title, format) }).click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

function useFormat(article, format) {
  localStorage.setItem('format', format)
  for (const input of formats) input.checked = input.value === format
  $('source').textContent = article.outputs[format]
  $('source').scrollTop = 0
  $('copy').textContent = `复制 ${FORMATS[format].label}`
  $('download').textContent = FORMATS[format].download
  $('copy').onclick = () => copy(article, format)
  $('download').onclick = () => download(article, format)
  return copy(article, format)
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
  const index = tabs.indexOf(event.currentTarget)
  const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: -1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  const tab = tabs.at(next % tabs.length)
  tab.focus()
  tab.click()
}

/* ---------- 渲染 ---------- */
function show(article) {
  $('title').textContent = article.title
  $('meta').textContent = describe(article)
  $('notice').textContent = article.notice
  // 预览里的图片会联网，所以切过去才建，且只建一次
  $('tab-preview').addEventListener('click', () => $('preview').append(...renderPreview(article.body)), { once: true })
  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', moveTab)
  }
  for (const input of formats) input.addEventListener('change', () => useFormat(article, input.value))
  $('article').hidden = false
}

function showError({ message, cause }) {
  setStatus(message, 'error')
  $('detail').textContent = cause?.message ?? ''
}

async function readArticle() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const page = await readPage(tab.id).catch(cause => { throw new Error('浏览器不允许扩展读取这个页面', { cause }) })
  return buildArticle(page).catch(cause => { throw new Error('提取失败', { cause }) })
}

setUpAccess($('access'), $('access-hint'))
try {
  const article = await readArticle()
  show(article)
  await useFormat(article, savedFormat())
} catch (error) {
  showError(error)
}
