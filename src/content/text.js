/* ============================================================
 * 文字度量：定位、裁剪、清理、校验共用同一把尺子
 * ============================================================ */
export const squash = text => text.replace(/[\s\u200b\u00ad\ufeff]+/g, '')

// 一个汉字的信息量约等于两个字母
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu
export const weigh = text => squash(text).length + (text.match(CJK)?.length ?? 0)

const PROSE_WEIGHT = 40
export const isProse = (text, linkText = '') => weigh(text) >= PROSE_WEIGHT && weigh(linkText) * 2 < weigh(text)

export const linkTextOf = element =>
  element.closest('a[href]') ? element.textContent : [...element.querySelectorAll('a[href]')].map(a => a.textContent).join('')

export const linkShareOf = element => weigh(linkTextOf(element)) / Math.max(1, weigh(element.textContent))

/* ---------- 在长文里找一段：先求完全一致，再用首尾定位 ---------- */
const ANCHOR = 16
export function findRange(text, key, from = 0) {
  const start = text.indexOf(key, from)
  if (start >= 0) return [start, start + key.length]
  if (key.length < ANCHOR * 2) return null
  const head = text.indexOf(key.slice(0, ANCHOR), from)
  const tail = text.indexOf(key.slice(-ANCHOR), head + ANCHOR)
  const isNear = head >= 0 && tail >= 0 && tail - head < key.length * 3
  return isNear ? [head, tail + ANCHOR] : null
}
