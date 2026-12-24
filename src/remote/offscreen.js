/* ============================================================
 * 离屏页面：只做一件事，快照 → 指定格式的正文
 *
 * 模型要先解压才能用。动态引入，好让监听在页面加载完时就已注册。
 * ============================================================ */
const article = import('../article.js')

async function convert({ page, format }) {
  const { buildArticle } = await article
  const { url, title, isArticle, notice, outputs } = await buildArticle(page)
  return { url, title, isArticle, notice, output: outputs[format] }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.target !== 'offscreen') return false
  convert(message).catch(({ message: error }) => ({ error })).then(reply)
  return true
})
