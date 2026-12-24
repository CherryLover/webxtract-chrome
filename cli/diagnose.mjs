/* ============================================================
 * 连不上时，找出卡在哪一步
 *
 * 没有授权的插件没法和命令行说话，所以这里只读地看两处：
 * Chrome 的进程锁，和配置文件里本插件自己的那一条记录。
 * ============================================================ */
import { existsSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { COMMAND, DIST, VERSION, extensionId, manifestIn, readConfig } from './paths.mjs'

// 锁是一个链接，内容是「主机名-进程号」
function isRunning(userData) {
  try {
    process.kill(Number(readlinkSync(join(userData, 'SingletonLock')).split('-').at(-1)), 0)
    return true
  } catch ({ code }) { return code === 'EPERM' }
}

const readJson = path => { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return {} } }

function findRecords({ userData, id }) {
  return readdirSync(userData, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(({ name }) => ['Secure Preferences', 'Preferences'].map(file => readJson(join(userData, name, file)).extensions?.settings?.[id]).find(Boolean))
    .filter(Boolean)
}

const isDisabled = ({ disable_reasons: reasons = [] }) => Array.isArray(reasons) ? reasons.length > 0 : Boolean(reasons)
const versionOf = record => record.service_worker_registration_info?.version ?? '旧版' // 0.5.0 之前没有后台，也就没有这一项
const isGranted = ({ active_permissions: { api = [], explicit_host: hosts = [] } = {} }) => api.includes('nativeMessaging') && hosts.length > 0

// 返回 { code, text }。code 为 waiting 时，等一会儿就会自己连上
const RECENT = '。刚操作过的，过十秒再看' // Chrome 隔一会儿才把状态写到磁盘

export function diagnose() {
  const config = readConfig()
  const again = `请运行 ${COMMAND} install`
  if (!config) return { code: 'not-installed', text: '还没有登记，请运行 install' }
  if (!existsSync(manifestIn(config.userData))) return { code: 'not-installed', text: `Chrome 里的登记文件不见了，${again}` }
  if (!existsSync(config.node)) return { code: 'no-node', text: `登记时用的 node 不见了（${config.node}），${again}` }
  if (!existsSync(DIST)) return { code: 'not-built', text: '插件还没有构建，请运行 npm run build' }
  if (extensionId(realpathSync(DIST)) !== config.id) return { code: 'moved', text: `项目换了位置，${again}，并在 chrome://extensions 重新加载 ${DIST}` }
  if (!isRunning(config.userData)) return { code: 'no-chrome', text: 'Chrome 没有打开' }
  const records = findRecords(config)
  if (!records.length) return { code: 'no-extension', text: `Chrome 里没有这个插件，请在 chrome://extensions 加载 ${DIST}${RECENT}` }
  if (records.every(isDisabled)) return { code: 'disabled', text: '插件被停用了，请在 chrome://extensions 打开' }
  if (!records.some(record => versionOf(record) === VERSION)) return { code: 'outdated', text: `Chrome 里的插件还是${versionOf(records[0])}，命令行是 ${VERSION}：请在 chrome://extensions 点插件的刷新按钮${RECENT}` }
  if (!records.some(isGranted)) return { code: 'not-allowed', text: `还没有允许命令行控制：点插件图标，打开「允许命令行控制」${RECENT}` }
  return { code: 'waiting', text: '已经允许，但插件还没连上：点一下插件图标，或在 chrome://extensions 刷新插件' }
}
