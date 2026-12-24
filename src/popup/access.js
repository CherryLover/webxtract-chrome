/* ============================================================
 * 弹窗里的「允许命令行控制」开关
 *
 * Chrome 弹出授权框时可能会关掉弹窗，所以连接由后台负责。
 * ============================================================ */
import { ACCESS, isAllowed } from '../remote/access.js'

const HINT = '终端里的 webxtract-chrome 命令可以用这个浏览器打开网页、取回正文。你在本机运行的程序，都能用它读到你登录后看得到的网页。'
const NOT_CONNECTED = '已允许，还没连上命令行。第一次用，先在项目目录运行 node cli/main.mjs install。'

export async function setUpAccess(toggle, hint) {
  async function refresh() {
    toggle.checked = await isAllowed()
    if (!toggle.checked) { hint.textContent = HINT; return }
    const { isConnected } = await chrome.runtime.sendMessage('connect')
    hint.textContent = isConnected ? '已连上命令行。' : NOT_CONNECTED
  }
  toggle.addEventListener('change', async () => {
    await (toggle.checked ? chrome.permissions.request(ACCESS) : chrome.permissions.remove(ACCESS)).catch(({ message }) => { hint.textContent = message })
    await refresh()
  })
  await refresh()
}
