/* ============================================================
 * 语法树的通用操作
 * ============================================================ */
const NESTED = new Set(['strong', 'em', 'del', 'link'])

// 语法树里的全部可读文字，用来核对正文有没有丢
export function textOf(nodes) {
  return nodes.map(node => {
    if (node.type === 'break') return '\n'
    if (node.type === 'table') return [node.header, ...node.rows].map(row => row.map(textOf).join(' ')).join('\n')
    if (node.type === 'list') return node.items.map(item => textOf(item.children)).join('\n')
    if (node.type === 'figure') return `${textOf(node.children)}\n${textOf(node.caption)}`
    return node.text ?? node.value ?? node.label ?? textOf(node.children ?? [])
  }).join('')
}

/* ---------- 合并相邻的同类节点，去掉空标记和重复嵌套 ---------- */
export function mergeInline(nodes, parents = []) {
  const merged = []
  for (const node of nodes) {
    if (!NESTED.has(node.type)) { append(merged, node); continue }
    const children = mergeInline(node.children, [...parents, node.type])
    const isEmpty = !children.some(child => child.type !== 'text' && child.type !== 'break' || child.text?.trim())
    if (isEmpty || parents.includes(node.type)) children.forEach(child => append(merged, child))
    else hoist(merged, node, children)
  }
  return merged
}

// 标记内侧的首尾空白和换行移到外面，否则 Markdown 不认
function hoist(merged, node, children) {
  const isBlank = child => child?.type === 'break' || child?.type === 'text' && !child.text.trim()
  let [from, to] = [0, children.length]
  while (isBlank(children[from])) append(merged, children[from++])
  while (isBlank(children[to - 1])) to--
  const inner = children.slice(from, to)
  const [head, tail] = [inner[0], inner.at(-1)]
  const [hasLead, hasTrail] = [head.type === 'text' && head.text.startsWith(' '), tail.type === 'text' && tail.text.endsWith(' ')]
  if (hasLead) append(merged, { type: 'text', text: ' ' })
  append(merged, { ...node, children: trimInline(inner) })
  if (hasTrail) append(merged, { type: 'text', text: ' ' })
  children.slice(to).forEach(child => append(merged, child))
}

function append(nodes, node) {
  const last = nodes.at(-1)
  const isSame = last?.type === node.type && (node.type === 'text' || /^(strong|em|del)$/.test(node.type))
  if (!isSame) nodes.push(node)
  else if (node.type === 'text') nodes[nodes.length - 1] = { type: 'text', text: (last.text + node.text).replace(/ {2,}/g, ' ') }
  else nodes[nodes.length - 1] = { ...last, children: mergeInline([...last.children, ...node.children]) }
}

/* ---------- 去掉首尾空白、换行两侧的空格、连续换行 ---------- */
export function trimInline(nodes) {
  const isBreak = node => !node || node.type === 'break'
  const solid = nodes.filter((node, i) => node.type !== 'text' || node.text.trim() || !isBreak(nodes[i - 1]) && !isBreak(nodes[i + 1]))
  const single = solid.filter((node, i) => node.type !== 'break' || i > 0 && i < solid.length - 1 && solid[i - 1].type !== 'break')
  while (single.at(-1)?.type === 'break') single.pop()
  return single.map((node, i) => {
    if (node.type !== 'text') return node
    const text = isBreak(single[i - 1]) ? node.text.trimStart() : node.text
    return { type: 'text', text: isBreak(single[i + 1]) ? text.trimEnd() : text }
  })
}
