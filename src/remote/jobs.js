/* ============================================================
 * 命令行的一次抓取：开标签页 → 等稳定 → 快照 → 提取 → 关标签页
 *
 * 提取和点图标是同一个 buildArticle，只是换到离屏页面里跑，
 * 因为 service worker 没有 DOMParser。
 * ============================================================ */
import { readPage } from '../page.js'
import { Failure, judgeArticle, judgeLoad } from './judge.js'
import { inspect, untilStable } from './load.js'

const MAX_TABS = 4 // 所有命令加起来，同时开着的标签页

/* ---------- 排队 ---------- */
const waiting = []
let running = 0
async function takeTurn() {
  if (running >= MAX_TABS) await new Promise(resolve => waiting.push(resolve))
  else running++
  return () => { waiting.length ? waiting.shift()() : running-- }
}

/* ---------- 离屏页面：有活才开，没活就关 ---------- */
let users = 0
let change = Promise.resolve()
const setOffscreen = isOpen => change = change.catch(() => {}).then(async () => {
  if (isOpen !== users > 0 || isOpen === await chrome.offscreen.hasDocument()) return
  if (!isOpen) return chrome.offscreen.closeDocument()
  await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['DOM_PARSER'], justification: '解析网页快照，提取正文' })
})

async function convert(page, format) {
  users++
  try {
    await setOffscreen(true)
    const { error, ...article } = await chrome.runtime.sendMessage({ target: 'offscreen', page, format })
    if (error) throw new Failure('empty', error)
    return article
  } finally {
    users--
    setOffscreen(false)
  }
}

/* ---------- 标签页 ---------- */
async function openTab(url) {
  const [anyWindow] = await chrome.windows.getAll({ windowTypes: ['normal'] })
  if (anyWindow) return chrome.tabs.create({ url, active: false })
  const { tabs: [tab] } = await chrome.windows.create({ url, focused: false }) // 一个窗口都没开着
  return tab
}

// 网页弹出对话框时脚本会一直卡住，所以每一步都要能被打断
function untilAborted(signal, work) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason instanceof Failure ? signal.reason : new Failure('cancelled', '已取消'))
    if (signal.aborted) return stop()
    signal.addEventListener('abort', stop, { once: true })
    work().then(resolve, reject)
  })
}

const isWebUrl = url => URL.canParse(url) && /^https?:$/.test(new URL(url).protocol)

async function extractTab(tabId, format, signal, requested) {
  const load = requested ? await untilStable(tabId, signal) : await inspect(tabId)
  judgeLoad(load, requested)
  const article = await convert(await readPage(tabId), format)
  judgeArticle(load, article, requested)
  return article
}

/* ---------- 两个接口 ---------- */
export async function extractUrl({ url, format, keep, timeout }, signal) {
  if (!isWebUrl(url)) throw new Failure('bad-url', '只支持 http 和 https 网址')
  const release = await takeTurn()
  const timer = new AbortController()
  const alarm = setTimeout(() => timer.abort(new Failure('timeout', `${timeout} 秒内没有加载完`)), timeout * 1000)
  let tab
  try {
    if (signal.aborted) throw new Failure('cancelled', '已取消')
    tab = await openTab(url)
    const either = AbortSignal.any([signal, timer.signal])
    return await untilAborted(either, () => extractTab(tab.id, format, either, url))
  } finally {
    clearTimeout(alarm)
    if (tab && !keep) await chrome.tabs.remove(tab.id).catch(() => {}) // 可能已经被用户关掉
    release()
  }
}

export async function extractCurrent({ format, timeout }, signal) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true, windowType: 'normal' })
  if (!tab) throw new Failure('no-tab', '没有打开的标签页')
  const timer = AbortSignal.timeout(timeout * 1000)
  return untilAborted(AbortSignal.any([signal, timer]), () => extractTab(tab.id, format, signal))
    .catch(error => { throw timer.aborted ? new Failure('timeout', `${timeout} 秒内没有完成`) : error })
}
