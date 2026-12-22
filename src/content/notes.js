/* ============================================================
 * 脚注：正文角标 <sup><a href="#x"> ↔ 注释条目
 * ============================================================ */
const targetOf = (doc, link) => {
  const id = link.getAttribute('href').split('#')[1] ?? ''
  try { return doc.getElementById(decodeURIComponent(id)) } catch { return doc.getElementById(id) }
}

// 返回 { refs: 角标链接 → 编号, items: 注释元素 → 编号 }
export function findNotes(doc, container) {
  const refs = new Map()
  const items = new Map()
  for (const link of container.querySelectorAll('sup a[href*="#"], a[role="doc-noteref"]')) {
    const target = targetOf(doc, link)
    const item = target?.closest('li') ?? target?.closest('p,dd,aside,div')
    if (!item || target.closest('sup') || item.contains(link) || link.closest('li') && items.has(link.closest('li'))) continue
    if (!items.has(item)) items.set(item, items.size + 1)
    refs.set(link, items.get(item))
  }
  return { refs, items }
}

// 注释里跳回正文的「↩︎」「^」「a b」
export const isBacklink = link =>
  link.matches('a[href*="#"]') && (link.getAttribute('role') === 'doc-backlink' || [...link.textContent.trim()].length <= 3)
