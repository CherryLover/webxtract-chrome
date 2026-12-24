/* ============================================================
 * 约定：各种文件放在哪、叫什么
 * ============================================================ */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const HOST = 'io.github.cherrylover.webxtract_chrome'
export const COMMAND = 'webxtract-chrome'

export const ROOT = realpathSync(join(import.meta.dirname, '..'))
export const DIST = join(ROOT, 'dist')
export const { version: VERSION } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

/* ---------- 自己的目录：配置、host 启动脚本、socket。仅当前用户可进 ---------- */
export const HOME = process.env.WEBXTRACT_CHROME_HOME ?? join(homedir(), '.webxtract-chrome')
export const CONFIG = join(HOME, 'config.json')
export const LAUNCHER = join(HOME, 'host')
export const SOCKETS = join(HOME, 'run')
export const readConfig = () => existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : null

/* ---------- Chrome 的用户数据目录 ---------- */
const CHROME = {
  darwin: join(homedir(), 'Library/Application Support/Google/Chrome'),
  linux: join(homedir(), '.config/google-chrome'),
}
export const DEFAULT_USER_DATA = CHROME[process.platform]
export const manifestIn = userData => join(userData, 'NativeMessagingHosts', `${HOST}.json`)

// 未打包扩展的 ID 由所在目录决定：绝对路径的 SHA-256 前 32 位，0-f 换成 a-p
export const extensionId = dir =>
  createHash('sha256').update(dir).digest('hex').slice(0, 32).replace(/./g, digit => String.fromCharCode(97 + Number.parseInt(digit, 16)))
