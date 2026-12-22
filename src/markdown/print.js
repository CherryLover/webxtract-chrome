/* ============================================================
 * 语法树 → Markdown（GFM）
 * ============================================================ */

/* ---------- 转义：只处理真会被误读的字符，保持源码可读 ---------- */
const escapeText = text => text
  .replace(/\\(?=[!-/:-@[-`{-~])/g, '\\\\')
  .replace(/[*`]/g, '\\$&')
  .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
  .replace(/~~/g, '\\~~')
  .replace(/<(?=[a-z/!?])/gi, '\\<')
  .replace(/&(?=#?\w+;)/g, '\\&')
  .replace(/\[(?=\^|[^\]]*\](?:[(:[]|$))/g, '\\[')
  .replace(/!$/, '\\!')

const escapeLineStart = line => line
  .replace(/^(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|={2,}\s*$|-{2,}\s*$)/, '\\$1')
  .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')

const escapeUrl = url => url.replace(/[\s()<>\\|]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
const escapeAlt = alt => alt.replace(/[\\[\]]/g, '\\$&')

function fence(value, char, least) {
  const longest = Math.max(0, ...(value.match(new RegExp(`${char}+`, 'g')) ?? []).map(run => run.length))
  return char.repeat(Math.max(least, longest + 1))
}

function codeSpan(value) {
  const mark = fence(value, '`', 1)
  const pad = /^`|`$/.test(value) ? ' ' : ''
  return `${mark}${pad}${value}${pad}${mark}`
}

/* ---------- 行内 ---------- */
const MARKS = { strong: '**', em: '*', del: '~~' }
const PUNCTUATION = /[\p{P}\p{S}]/u
const WORD = /[^\s\p{P}\p{S}]/u

// **“重点”**后 不会被识别为加粗：标记内侧是标点、外侧紧贴文字时，需要补一个空格
function joinMarks(parts) {
  return parts.reduce((output, { text, mark }, i) => {
    const inner = mark ? [...text.slice(mark.length, -mark.length)] : []
    const before = mark && WORD.test([...output].at(-1) ?? '') && PUNCTUATION.test(inner[0]) ? ' ' : ''
    const after = mark && WORD.test([...(parts[i + 1]?.text ?? '')][0] ?? '') && PUNCTUATION.test(inner.at(-1)) ? ' ' : ''
    return output + before + text + after
  }, '')
}

const isBareLink = ({ url, children }) => children.length === 1 && children[0].text === url && !/[\s<>\\|]/.test(url)

const INLINE = {
  text: node => escapeText(node.text),
  note: node => node.text,
  code: node => codeSpan(node.value),
  math: node => `$${node.value.replace(/\s+/g, ' ')}$`,
  image: node => `![${escapeAlt(node.alt)}](${escapeUrl(node.url)})`,
  link: node => isBareLink(node) ? `<${node.url}>` : `[${inline(node.children)}](${escapeUrl(node.url)})`,
  ref: node => `[^${node.id}]`,
  break: () => '  \n',
}

function inline(nodes) {
  return joinMarks(nodes.map((node, i) => {
    const mark = MARKS[node.type]
    if (mark) return { text: `${mark}${inline(node.children)}${mark}`, mark }
    const text = INLINE[node.type](node)
    const isBareEnd = node.type === 'text' && nodes[i + 1]?.type !== 'link'
    return { text: isBareEnd ? text.replace(/\\!$/, '!') : text }
  }))
}

const lines = nodes => inline(nodes).split('\n').map(escapeLineStart).join('\n')

/* ---------- 块 ---------- */
const cell = nodes => inline(nodes).replace(/ *\n/g, '<br>').replace(/\|/g, '\\|')
const row = cells => `| ${cells.map(cell).join(' | ')} |`
const indent = (text, prefix) => text.split('\n').map((line, i) => i && line ? prefix + line : line).join('\n')

function printList({ items, isOrdered, start }) {
  const isLoose = items.some(item => item.children.filter(child => child.type !== 'list').length > 1)
  return items.map((item, i) => {
    const bullet = isOrdered ? `${start + i}. ` : '- '
    const box = item.checked === null ? '' : `[${item.checked ? 'x' : ' '}] `
    return bullet + box + indent(printBlocks(item.children, isLoose ? '\n\n' : '\n'), ' '.repeat(bullet.length))
  }).join(isLoose ? '\n\n' : '\n')
}

const BLOCKS = {
  heading: node => `${'#'.repeat(node.depth)} ${inline(node.children)}`,
  paragraph: node => lines(node.children),
  figure: node => [node.children, node.caption].map(lines).join('\n\n'),
  quote: node => printBlocks(node.children).split('\n').map(line => line ? `> ${line}` : '>').join('\n'),
  list: printList,
  table: node => [row(node.header), `|${' --- |'.repeat(node.header.length)}`, ...node.rows.map(row)].join('\n'),
  code: node => { const mark = fence(node.value, '`', 3); return `${mark}${node.language}\n${node.value}\n${mark}` },
  mathBlock: node => `$$\n${node.value}\n$$`,
  rule: () => '---',
  footnote: node => `[^${node.id}]: ${indent(printBlocks(node.children), '    ')}`,
}

// 相邻两个同类列表之间不隔开就会并成一个
const separator = (blocks, i, gap) => blocks[i].type === 'list' && blocks[i - 1].type === 'list' ? '\n\n<!-- -->\n\n' : gap

function printBlocks(blocks, gap = '\n\n') {
  return blocks.map((block, i) => (i ? separator(blocks, i, gap) : '') + BLOCKS[block.type](block)).join('')
}

export const printInline = nodes => inline(nodes).replace(/^ +| +$/g, '')
export const print = blocks => printBlocks(blocks)
