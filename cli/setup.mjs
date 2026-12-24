/* ============================================================
 * install / uninstall：只写自己的三个文件，只删自己写的
 *
 *   Chrome 的 NativeMessagingHosts/<名字>.json   告诉 Chrome host 在哪
 *   ~/.webxtract-chrome/                          启动脚本、配置、socket
 *   ~/.local/bin/webxtract-chrome                 命令本身
 * ============================================================ */
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { Failure } from './client.mjs'
import { COMMAND, CONFIG, DEFAULT_USER_DATA, DIST, HOME, HOST, LAUNCHER, ROOT, SOCKETS, extensionId, manifestIn, readConfig } from './paths.mjs'

const MARK = `# 由 ${COMMAND} install 生成`

/* ---------- node 的绝对路径：Chrome 启动 host 时 PATH 里没有它 ---------- */
// Homebrew 的真实路径带版本号，升级就失效，所以优先用不变的那个链接
const STABLE = ['/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node']
const nodePath = () => STABLE.find(path => existsSync(path) && realpathSync(path) === realpathSync(process.execPath)) ?? process.execPath

const quote = text => `'${text.replaceAll("'", `'\\''`)}'`
const script = (node, file) => `#!/bin/sh\n${MARK}\nWEBXTRACT_CHROME_HOME=${quote(HOME)} exec ${quote(node)} ${quote(join(ROOT, 'cli', file))} "$@"\n`
const isOurs = path => readFileSync(path, 'utf8').includes(MARK)

function writeScript(path, text) {
  if (existsSync(path) && !isOurs(path)) throw new Failure('exists', `${path} 已经存在，而且不是本工具装的，没有覆盖`)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
  chmodSync(path, 0o755)
}

export function install({ 'user-data-dir': userDataDir, 'bin-dir': binDir }) {
  if (!DEFAULT_USER_DATA) throw new Failure('unsupported', '命令行功能目前只支持 macOS 和 Linux')
  if (!existsSync(join(DIST, 'manifest.json'))) throw new Failure('not-built', `还没有构建，请先在 ${ROOT} 运行 npm run build`)
  if (Buffer.byteLength(SOCKETS) > 88) throw new Failure('too-long', `${SOCKETS} 太长，系统不允许在里面建 socket`) // macOS 的上限是 104 字节
  const userData = resolve(userDataDir ?? DEFAULT_USER_DATA)
  if (!existsSync(userData)) throw new Failure('no-chrome', `没找到 Chrome 的数据目录 ${userData}，请先打开一次 Chrome`)

  const node = nodePath()
  const bin = join(resolve(binDir ?? join(homedir(), '.local/bin')), COMMAND)
  const id = extensionId(realpathSync(DIST))
  writeScript(bin, script(node, 'main.mjs'))
  mkdirSync(HOME, { recursive: true, mode: 0o700 })
  chmodSync(HOME, 0o700)
  writeScript(LAUNCHER, script(node, 'host.mjs'))
  const manifest = manifestIn(userData)
  mkdirSync(dirname(manifest), { recursive: true })
  writeFileSync(manifest, `${JSON.stringify({
    name: HOST, description: 'webxtract 正文提取：命令行连接', path: LAUNCHER, type: 'stdio', allowed_origins: [`chrome-extension://${id}/`],
  }, null, 2)}\n`)
  writeFileSync(CONFIG, `${JSON.stringify({ userData, bin, node, id }, null, 2)}\n`)

  const isInPath = process.env.PATH.split(delimiter).includes(dirname(bin))
  return { bin, manifest, isInPath }
}

export function uninstall() {
  const config = readConfig()
  if (!config) return []
  const files = [config.bin, manifestIn(config.userData)].filter(existsSync).filter(path => path !== config.bin || isOurs(path))
  for (const path of [...files, HOME]) rmSync(path, { recursive: true, force: true })
  return [...files, HOME]
}
