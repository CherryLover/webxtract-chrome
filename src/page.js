/* ============================================================
 * 当前标签页 → 文章；唯一接触 chrome.* 和 webxtract 的地方
 * ============================================================ */
import { extract } from 'webxtract'
import { buildArticle } from './article.js'

// 在网页里执行，必须自包含，不能引用外部变量
const snapshot = () => ({
  url: location.href,
  base: document.baseURI,
  title: document.title,
  html: document.documentElement.outerHTML,
  text: document.body?.innerText ?? '',
  images: [...document.querySelectorAll('img')].map(img => img.complete && img.naturalWidth ? [img.naturalWidth, img.naturalHeight] : ['', '']),
})

async function readActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: snapshot })
    .catch(cause => { throw new Error('浏览器不允许扩展读取这个页面', { cause }) })
  return result
}

export async function readArticle() {
  const page = await readActiveTab()
  const result = await extract(page.html, { url: page.url })
    .catch(cause => { throw new Error('提取失败', { cause }) })
  return buildArticle(page, result)
}
