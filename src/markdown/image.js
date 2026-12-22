/* ============================================================
 * <img> → 真实图片地址
 *
 * 懒加载页面的 src 往往只是占位图，真地址藏在 data-* 或 srcset。
 * ============================================================ */
const LAZY = ['data-original', 'data-actualsrc', 'data-src', 'data-lazy-src', 'data-lazyload', 'data-lazy', 'data-echo', 'data-url', 'data-original-src']
const PLACEHOLDER = /(^|[/_.-])(placeholder|blank|spacer|loading|lazy|lazyload|transparent|1x1|pixel|grey|gray)([_.-][^/]*)?\.(gif|png|svg|jpe?g|webp)([?#]|$)/i
const SMALL_DATA = 1024
const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f]+$/u

export function absolute(value, base, protocols = ['http:', 'https:']) {
  try {
    const url = new URL(value.trim(), base)
    return protocols.includes(url.protocol) ? url.href : null
  } catch { return null }
}

/* ---------- srcset：取最大的一张。地址里可能有逗号，不能直接 split ---------- */
function largest(srcset) {
  const entries = [...(srcset ?? '').matchAll(/\s*(\S*[^\s,])(?:\s+([\d.]+)([wx]))?\s*(?:,|$)/g)]
  return entries.sort((a, b) => Number(b[2] ?? 1) - Number(a[2] ?? 1))[0]?.[1]
}

const srcsetsOf = img => [img, ...(img.closest('picture')?.querySelectorAll('source') ?? [])]
  .flatMap(el => [el.getAttribute('srcset'), el.getAttribute('data-srcset')])

const isPixel = img => {
  const [measured, height] = (img.dataset.wxSize ?? '').split('x')
  const declared = ['width', 'height'].map(name => img.getAttribute(name) ?? img.getAttribute('style')?.match(new RegExp(`(?:^|;)\\s*${name}:\\s*(\\d+)px`))?.[1])
  const isTiny = value => value != null && value !== '' && Number.parseFloat(value) <= 2
  return isTiny(measured) && isTiny(height) || declared.every(isTiny)
}

const embeddedNote = (src, alt) => {
  const size = Math.max(1, Math.round(src.length * 0.75 / 1024))
  return { type: 'note', text: `〔内嵌图片${alt && `：${alt}`}，约 ${size} KB，未收录〕` }
}

// 返回 image / text / note 节点；占位图和跟踪像素返回 null
export function readImage(img, base) {
  const alt = (img.getAttribute('alt') || img.getAttribute('title') || '').replace(/\s+/g, ' ').trim()
  if (EMOJI_ONLY.test(alt)) return { type: 'text', text: alt }

  const src = img.getAttribute('src')?.trim() ?? ''
  const usable = value => value && !/^(data|blob|about):/i.test(value) ? absolute(value, base) : null
  const lazy = LAZY.map(name => usable(img.getAttribute(name))).find(Boolean)
  const responsive = srcsetsOf(img).map(value => usable(largest(value))).find(Boolean)
  const isPlaceholder = PLACEHOLDER.test(src) || isPixel(img)
  const url = lazy ?? (isPlaceholder ? null : usable(src)) ?? responsive
  if (url) return { type: 'image', url, alt }

  const isEmbedded = /^data:/i.test(src) && src.length > SMALL_DATA || /^blob:/i.test(src)
  return isEmbedded ? embeddedNote(src, alt) : null
}
