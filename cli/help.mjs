/* ============================================================
 * 命令、选项、退出码只在这里定义一次：解析参数和帮助都用它
 * ============================================================ */
import { COMMAND } from './paths.mjs'

export const OPTIONS = {
  format: { type: 'string', default: 'md', value: 'md|json', help: '输出格式。多个网址的 json 是一个数组' },
  out: { type: 'string', value: '文件', help: '写到文件，不写标准输出' },
  timeout: { type: 'string', default: '30', value: '秒', help: '每个网页最多等多久，最长 600' },
  current: { type: 'boolean', help: '抓正在看的标签页，不新开' },
  keep: { type: 'boolean', help: '抓完不关标签页，默认会关' },
  'user-data-dir': { type: 'string', value: '目录', help: '只用于 install：Chrome 数据目录，默认是 Chrome 的标准位置' },
  'bin-dir': { type: 'string', value: '目录', help: '只用于 install：命令装到哪，默认 ~/.local/bin' },
  help: { type: 'boolean', short: 'h', help: '显示这份帮助' },
  version: { type: 'boolean', short: 'v', help: '显示版本' },
}

export const COMMANDS = {
  install: '登记到 Chrome，并安装本命令',
  status: '检查连接，说明卡在哪一步',
  uninstall: '移除 install 写入的文件',
}

export const EXIT = {
  0: '成功',
  1: '有网页没抓到，原因在标准错误里',
  2: '参数写错了',
  3: '没连上插件，可用 status 查原因',
  130: '被 Ctrl+C 中断',
}

const EXAMPLES = [
  ['抓一个网页', `${COMMAND} https://example.com/post`],
  ['要 JSON', `${COMMAND} https://example.com/post --format json`],
  ['存成文件', `${COMMAND} https://example.com/post --out post.md`],
  ['一次抓多个', `${COMMAND} https://example.com/a https://example.com/b`],
  ['抓正在看的标签页', `${COMMAND} --current`],
  ['接到别的命令', `${COMMAND} https://example.com/post | pbcopy`],
]

/* ---------- 排版：汉字占两格 ---------- */
const widthOf = text => [...text].reduce((sum, char) => sum + (char > '\u2e7f' ? 2 : 1), 0)
function table(rows) {
  const width = Math.max(...rows.map(([left]) => widthOf(left)))
  return rows.map(([left, right]) => `  ${left}${' '.repeat(width - widthOf(left) + 2)}${right}`).join('\n')
}

const flagOf = ([name, { short, value }]) => `${short ? `-${short}, ` : ''}--${name}${value ? ` <${value}>` : ''}`
const optionRow = entry => [flagOf(entry), entry[1].help + (entry[1].default ? `，默认 ${entry[1].default}` : '')]

export const HELP = `用你自己的 Chrome 打开网页，取回正文（Markdown 或 JSON）。

用法
  ${COMMAND} <网址>... [选项]
  ${COMMAND} --current [选项]
  ${COMMAND} <命令>

命令
${table(Object.entries(COMMANDS))}

选项
${table(Object.entries(OPTIONS).map(optionRow))}

例子
${table(EXAMPLES)}

标准输出只有正文，进度和错误走标准错误。退出码
${table(Object.entries(EXIT))}

第一次使用
  1. 在项目目录运行 node cli/main.mjs install
  2. 打开 chrome://extensions，加载项目里的 dist 文件夹；已经装过就点刷新
  3. 点插件图标，打开「允许命令行控制」，在 Chrome 的提示里点允许
  4. 运行 ${COMMAND} status，看到「已连上」就可以用了
`
