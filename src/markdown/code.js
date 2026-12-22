/* ============================================================
 * 代码块与公式：内容必须原样保留
 * ============================================================ */
const LANGUAGE = /(?:^|\s)(?:language|lang|highlight-source|brush:)[-\s]*([\w+#.-]+)/i
const GUTTER = /(^|[\s_-])(line-?num(ber)?s?|lineno?s?|gutter|lnt?|copy(-?(btn|button))?)([\s_-]|$)/i
const NOT_LANGUAGE = /^(none|plain|plaintext|text|nohighlight)$/i

export function languageOf(pre) {
  const holders = [pre.querySelector('code'), pre, pre.parentElement, pre.parentElement?.parentElement].filter(Boolean)
  const names = holders.flatMap(el => [el.dataset.lang, el.dataset.language, el.getAttribute('class')?.match(LANGUAGE)?.[1]])
  const name = names.find(value => value && /^[\w+#.-]+$/.test(value) && !NOT_LANGUAGE.test(value))
  return name?.toLowerCase() ?? ''
}

function plainText(node) {
  if (node.nodeType === 3) return node.data
  if (node.nodeType !== 1 || node.matches('button,style,script') || GUTTER.test(node.getAttribute('class') ?? '')) return ''
  if (node.tagName === 'BR') return '\n'
  const text = [...node.childNodes].map(plainText).join('')
  return /^(DIV|P|LI|TR)$/.test(node.tagName) && !text.endsWith('\n') ? `${text}\n` : text
}

export function readCode(pre) {
  const value = [...pre.childNodes].map(plainText).join('').replace(/\u00a0/g, ' ').replace(/^\n+|\s+$/g, '')
  const isLineNumbers = pre.closest('table') && /^[\d\s]+$/.test(value) // 与代码并排的行号列
  return value && !isLineNumbers ? { type: 'code', language: languageOf(pre), value } : null
}

/* ---------- 公式：能找到 TeX 源码才输出 ---------- */
export function readMath(element) {
  const isScript = element.tagName === 'SCRIPT'
  const math = element.matches('math') ? element : element.querySelector('math')
  const tex = isScript ? element.textContent : math?.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? math?.getAttribute('alttext')
  if (!tex?.trim()) return null
  const isBlock = isScript ? /mode=display/.test(element.type) : math.getAttribute('display') === 'block' || Boolean(element.closest('.katex-display'))
  return { type: isBlock ? 'mathBlock' : 'math', value: tex.trim() }
}
