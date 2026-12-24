/* ============================================================
 * 标签页 → 带标注的快照。点图标和命令行都从这里读网页
 * ============================================================ */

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

export async function runInTab(tabId, func) {
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func })
  return result
}

export const readPage = tabId => runInTab(tabId, snapshot)
