/* ============================================================
 * 当前标签页 → 文章；唯一接触 chrome.* 的地方
 * ============================================================ */
import { buildArticle } from './article.js'

// 在网页里执行，必须自包含，不能引用外部变量。
// 只有活的页面知道元素看不看得见、图片显示多大，所以记在副本上带回来。
function snapshot() {
  const source = document.documentElement
  const copy = source.cloneNode(true)
  const copies = copy.querySelectorAll('*')
  source.querySelectorAll('*').forEach((element, i) => {
    if (document.body?.contains(element) && !element.checkVisibility({ visibilityProperty: true })) copies[i].setAttribute('data-wx-hidden', '')
    if (element.tagName === 'IMG' && element.naturalWidth && element.width) copies[i].setAttribute('data-wx-shown', element.width)
  })
  return {
    url: location.href,
    base: document.baseURI,
    title: document.title,
    html: copy.outerHTML,
  }
}

async function readActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: snapshot })
    .catch(cause => { throw new Error('浏览器不允许扩展读取这个页面', { cause }) })
  return result
}

export async function readArticle() {
  const page = await readActiveTab()
  return buildArticle(page).catch(cause => { throw new Error('提取失败', { cause }) })
}
