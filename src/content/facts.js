/* ============================================================
 * 已经单独给出的信息：标题、作者、日期
 *
 * 它们显示在弹窗顶部、写进 JSON 字段，正文开头不再重复。
 * ============================================================ */
import { squash, weigh } from './text.js'

const TITLE_SHARE = 0.8
const DAY = 864e5
const MAX_META = 120
const BYLINE = /^(by|作者|编辑|责编|文|撰文)[:：/|]*/i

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

export function cleanTitle(doc, title) {
  const key = squash(title)
  const source = [...doc.querySelectorAll('h1,h2')].find(heading => visibleText(heading).includes(key) || key.includes(squash(headingText(heading)) || ' ') && isSameTitle(headingText(heading), title, 0.6))
  return source && headingText(source) || title
}

export function isSameTitle(text, title, share = TITLE_SHARE) {
  const [a, b] = [squash(text), squash(title)]
  const same = [...a].findIndex((char, i) => char !== b[i])
  return Boolean(a) && (same < 0 ? a.length : same) >= Math.max(a.length, b.length) * share
}

/* ---------- 日期、作者 ---------- */
function datesIn(text) {
  const numeric = [...text.matchAll(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/g)].map(([, y, m, d]) => Date.UTC(y, m - 1, d))
  const english = [...text.matchAll(/\b[A-Z][a-z]{2,8}\.? \d{1,2}(?:st|nd|rd|th)?,? \d{4}\b|\b\d{1,2} [A-Z][a-z]{2,8}\.?,? \d{4}\b/g)]
    .map(([date]) => Date.parse(`${date.replace(/(\d)(st|nd|rd|th)/, '$1')} UTC`))
  return [...numeric, ...english].filter(Number.isFinite)
}

// 「2026-05-19 | 来源：…」这类信息行。完整的句子不算
export function isMeta(text, { authors, publishedAt }) {
  if (weigh(text) > MAX_META || /[。！？.!?]["”’)）]?\s*$/.test(text)) return false
  const isDated = publishedAt && datesIn(text).some(date => Math.abs(date - Date.parse(publishedAt)) <= DAY)
  const byline = squash(text).replace(BYLINE, '')
  return Boolean(isDated) || authors.length > 0 && byline === squash(authors.join('')) 
}
