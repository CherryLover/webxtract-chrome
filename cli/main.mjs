/* ============================================================
 * webxtract-chrome 命令
 *
 * 标准输出只有正文，其余都走标准错误。
 * 退出码见 help.mjs
 * ============================================================ */
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { Failure, connectAll } from './client.mjs'
import { diagnose } from './diagnose.mjs'
import { HELP, OPTIONS } from './help.mjs'
import { cleanLine, compose } from './text.mjs'
import { COMMAND, DIST, VERSION } from './paths.mjs'
import { install, uninstall } from './setup.mjs'

const FORMATS = { md: 'markdown', markdown: 'markdown', json: 'json' }
const PARALLEL = 3
const RECONNECT = 40_000 // 插件断开后，最多半分钟会自己连回来

const say = text => process.stderr.write(`${cleanLine(text)}\n`)
const print = text => new Promise(resolve => process.stdout.write(text, resolve))
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const usage = message => new Failure('usage', message)

/* ---------- 连接 ---------- */
const describeMismatch = version => `版本不一致：插件是 ${version}，命令行是 ${VERSION}。请在 chrome://extensions 点插件的刷新按钮`

async function connect() {
  let clients = await connectAll()
  const { code, text } = clients.length ? {} : diagnose()
  if (code === 'waiting') say('正在等插件连上…')
  for (const deadline = Date.now() + RECONNECT; code === 'waiting' && !clients.length && Date.now() < deadline;) {
    await wait(500)
    clients = await connectAll()
  }
  if (!clients.length) throw new Failure('not-connected', text)
  const [client, ...others] = clients
  for (const other of others) other.close()
  if (others.length) say(`有 ${clients.length} 个 Chrome 配置文件连着，用的是最近用过的那个`)
  if (client.version !== VERSION) say(describeMismatch(client.version))
  return client
}

/* ---------- 抓取 ---------- */
async function extractOne(client, target, params) {
  try {
    const { title, notice, isArticle, output } = await client.call(target ? 'open' : 'current', { ...params, url: target })
    say(`完成 ${target ?? '当前标签页'}：${title}${isArticle || !notice ? '' : `（${notice}）`}`)
    return output
  } catch ({ code, message }) {
    say(`失败 ${target ?? '当前标签页'}：${message} [${code}]`)
    return null
  }
}

async function extractAll(targets, { format, out, ...params }) {
  const client = await connect()
  const outputs = []
  const queue = targets.entries()
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (const [i, target] of queue) outputs[i] = await extractOne(client, target, { ...params, format })
  }))
  client.close()
  const done = outputs.filter(output => output !== null)
  const text = compose(done, format, targets.length > 1)
  if (done.length) out ? writeFileSync(out, text) : await print(text)
  return done.length === targets.length ? 0 : 1
}

function readRequest(urls, { format, timeout, current, keep = false, out }) {
  if (!Object.hasOwn(FORMATS, format)) throw usage('--format 只能是 md 或 json')
  if (!(Number(timeout) > 0 && Number(timeout) <= 600)) throw usage('--timeout 要在 0 到 600 秒之间')
  if (current && urls.length) throw usage('--current 不能和网址一起用')
  if (!current && !urls.length) throw usage('没有网址')
  const bad = urls.find(url => !URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol))
  if (bad) throw usage(`只支持 http 和 https 网址：${bad}`)
  return [current ? [undefined] : urls, { format: FORMATS[format], timeout: Number(timeout), keep, out }]
}

/* ---------- 子命令 ---------- */
const COMMANDS = {
  install(options) {
    const { bin, manifest, isInPath } = install(options)
    say(`已登记：${manifest}`)
    say(`已安装命令：${bin}`)
    if (!isInPath) say('这个目录不在 PATH 里，要用完整路径运行，或者自己把它加进 PATH')
    say(`接下来：打开 chrome://extensions，没装过就加载 ${DIST}，装过就点刷新；再点插件图标，打开「允许命令行控制」`)
  },
  uninstall() {
    const removed = uninstall()
    say(removed.length ? '已删除：' : '没有登记过，不用删除')
    removed.forEach(say)
  },
  async status() {
    const clients = await connectAll()
    for (const client of clients) client.close()
    if (!clients.length) throw new Failure('not-connected', diagnose().text)
    const old = clients.find(({ version }) => version !== VERSION)
    if (old) throw new Failure('not-connected', describeMismatch(old.version))
    say(`已连上，版本 ${VERSION}${clients.length > 1 ? `，共 ${clients.length} 个 Chrome 配置文件` : ''}`)
  },
}

const PARSE_ERRORS = {
  ERR_PARSE_ARGS_UNKNOWN_OPTION: name => `没有 ${name} 这个选项`,
  ERR_PARSE_ARGS_INVALID_OPTION_VALUE: name => `${name} 的写法不对：要么缺了值，要么多了值`,
}
function parse() {
  try { return parseArgs({ options: OPTIONS, allowPositionals: true }) } catch ({ code, message }) {
    throw usage(PARSE_ERRORS[code]?.(message.match(/--?[\w-]+/)?.[0]) ?? message)
  }
}

async function main() {
  const { values, positionals: [first, ...rest] } = parse()
  const text = values.help || process.argv.length === 2 ? HELP : values.version && `${VERSION}\n`
  if (text) return print(text).then(() => 0)
  if (Object.hasOwn(COMMANDS, first ?? '')) {
    if (rest.length) throw usage(`${first} 后面不用写别的`)
    return await COMMANDS[first](values) ?? 0
  }
  return extractAll(...readRequest([first, ...rest].filter(value => value !== undefined), values))
}

const EXIT_CODES = { usage: 2, 'not-connected': 3 }
process.on('SIGINT', () => process.exit(130)) // 连接一断，插件就会关掉标签页
process.on('SIGTERM', () => process.exit(143))
process.stdout.on('error', () => process.exit(1)) // 例如接了 head
main().catch(error => {
  say(error instanceof Failure ? error.message : `出错了：${error.message}`)
  if (error.code === 'usage') say(`用法见 ${COMMAND} --help`)
  return EXIT_CODES[error.code] ?? 1
}).then(code => { process.exitCode = code })
