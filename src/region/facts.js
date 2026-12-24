/* ============================================================
 * 已经单独给出的信息：标题、作者、日期
 *
 * 它们显示在弹窗顶部、写进 JSON 字段，正文开头不再重复。
 * ============================================================ */
import { squash, weigh } from './text.js'

const TITLE_SHARE = 0.8

/* ---------- 标题 ---------- */
const visibleText = heading => {
  const copy = heading.cloneNode(true)
  copy.querySelectorAll('style,script').forEach(extra => extra.remove()) // textContent 会把它们也算进来
  return squash(copy.textContent)
}

// 标题里的「[编辑]」、语言切换、锚点、隐藏文字不算标题
export function headingText(heading) {
  const copy = heading.cloneNode(true)
  const isHidden = heading.hasAttribute('data-wx-hidden')
  for (const extra of copy.querySelectorAll(`style,script,sup,button${isHidden ? '' : ',[data-wx-hidden]'}`)) extra.remove()
  const whole = weigh(copy.textContent)
  for (const link of copy.querySelectorAll('a')) if (weigh(link.textContent) * 2 < whole) link.remove()
  return copy.textContent.replace(/[\[【(]\s*[\])】]/g, '').replace(/\s+/g, ' ').trim()
}

// 「标题 - 站名」：页面上只出现过前半截，说明后半截是站名
function withoutSiteName(doc, title) {
  const shown = squash(doc.body.textContent)
  const heads = [...title.matchAll(/\s*(?:--| [-–—|_·] )\s*/g)].map(({ index }) => title.slice(0, index))
  if (shown.includes(squash(title))) return title
  return heads.reverse().find(head => head.length * 2 >= title.length && shown.includes(squash(head))) ?? title
}

export function cleanTitle(doc, title) {
  const key = squash(title)
  const source = [...doc.querySelectorAll('h1,h2')].find(heading => visibleText(heading).includes(key) || key.includes(squash(headingText(heading)) || ' ') && isSameTitle(headingText(heading), title, 0.6))
  return source && headingText(source) || withoutSiteName(doc, title)
}

export function isSameTitle(text, title, share = TITLE_SHARE) {
  const [a, b] = [squash(text), squash(title)]
  const same = [...a].findIndex((char, i) => char !== b[i])
  return Boolean(a) && (same < 0 ? a.length : same) >= Math.max(a.length, b.length) * share
}
