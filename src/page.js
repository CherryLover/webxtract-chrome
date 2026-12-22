/* ============================================================
 * 当前标签页 → { url, title, authors, publishedAt, body, isFallback }
 * ============================================================ */
import { extract } from 'webxtract'

// 在网页里执行，必须自包含，不能引用外部变量
const snapshot = () => ({
  url: location.href,
  title: document.title,
  html: document.documentElement.outerHTML,
  text: document.body?.innerText ?? '',
})

async function readActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: snapshot })
    .catch(cause => { throw new Error('浏览器不允许扩展读取这个页面', { cause }) })
  return result
}

async function runModel({ html, url }) {
  return extract(html, { url })
    .catch(cause => { throw new Error('提取失败', { cause }) })
}

// webxtract 判定「不是文章」时不返回正文，此时退回整页可见文字
export async function readArticle() {
  const page = await readActiveTab()
  const { title, authors, publishedAt, bodyText } = await runModel(page)
  const body = bodyText ?? page.text.trim()
  if (!body) throw new Error('这个页面没有可提取的文字')
  return { url: page.url, title: title ?? page.title, authors, publishedAt, body, isFallback: !bodyText }
}
