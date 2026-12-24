/* ============================================================
 * 等网页稳定：加载完，并且文字不再增加
 *
 * 由后台定时去看，不在网页里计时：后台标签页的计时器会被节流。
 * ============================================================ */
import { runInTab } from '../page.js'
import { Failure } from './judge.js'

const POLL = 300
const QUIET = 1000 // 加载完后，文字这么久没变就算稳定
const QUIET_SHORT = 3000 // 文字很少，多半还在渲染，多等一会儿
const QUIET_LOADING = 4000 // 一直加载不完（长连接、慢广告），但文字已经不变
const SHORT = 400
const MAX_SETTLE = 12000 // 文字一直在变，加载完后最多等这么久
const MAX_BLANK = 3000

// 在网页里执行，必须自包含
function look() {
  const isShown = element => element.checkVisibility({ visibilityProperty: true })
  const shown = selector => [...document.querySelectorAll(selector)].some(isShown)
  return {
    url: location.href,
    title: document.title,
    type: document.contentType,
    status: performance.getEntriesByType('navigation')[0]?.responseStatus ?? 0,
    isComplete: document.readyState === 'complete',
    text: document.body?.innerText.trim().slice(0, 2000) ?? '',
    size: document.body?.innerText.length ?? 0,
    hasPassword: shown('input[type=password]'),
    hasChallenge: shown('iframe[src*="challenges.cloudflare.com"],iframe[src*="captcha" i],#challenge-form,#captcha,[class*="captcha" i],[id*="nc_1_wrapper"]'),
  }
}

const REASONS = [
  [/error page/i, 'unreachable', '网页打不开：网络不通、网址不存在或证书有问题'],
  [/gallery|cannot access|cannot be scripted|must request permission|policy/i, 'restricted', '浏览器不允许扩展读取这个页面'],
]
function explain({ message }) {
  const [, code, text] = REASONS.find(([pattern]) => pattern.test(message)) ?? [null, 'unreadable', `读不到这个页面（${message}）`]
  return new Failure(code, text)
}

export const inspect = tabId => runInTab(tabId, look).catch(error => { throw explain(error) })

function quietFor({ isComplete, size }) {
  if (!isComplete) return QUIET_LOADING
  return size < SHORT ? QUIET_SHORT : QUIET
}

const isSame = (a, b) => a?.url === b.url && a.isComplete === b.isComplete && Math.abs(a.size - b.size) <= b.size * 0.01

export async function untilStable(tabId, signal) {
  const started = Date.now()
  let last = null
  let since = started // 从什么时候开始没变过
  let completeAt = null
  while (!signal.aborted) {
    await new Promise(resolve => setTimeout(resolve, POLL))
    const tab = await chrome.tabs.get(tabId).catch(() => { throw new Failure('closed', '标签页在抓取途中被关掉了，或者这个网址是下载文件') })
    const now = Date.now()
    const isIdle = tab.status === 'complete'
    if (isIdle && (!tab.url || tab.url === 'about:blank')) {
      if (now - started > MAX_BLANK) throw new Failure('no-page', '这个网址没有打开网页，可能是下载文件')
      continue
    }
    const load = await inspect(tabId).catch(error => { if (isIdle) throw error })
    if (!load) continue
    if (!isSame(last, load)) since = now
    if (load.isComplete) completeAt ??= now
    last = load
    if (now - since >= quietFor(load) || completeAt && now - completeAt >= MAX_SETTLE) return load
  }
}
