/* ============================================================
 * 后台：开关打开时，和本机的命令行 host 保持一条连接
 *
 * 连接在，service worker 就不会休眠；连接断了由闹钟唤醒重连。
 * 接口只有三个：打开并提取、提取当前页、状态。
 * ============================================================ */
import { isAllowed } from './access.js'
import { extractCurrent, extractUrl } from './jobs.js'

const HOST = 'io.github.cherrylover.webxtract_chrome'
const CHUNK = /[^]{1,200000}/gu // 按字符切，不会把一个字切成两半
const STEADY = 5000 // 连接撑过这么久才断，说明 host 装好了，值得马上重连
const jobs = new Map()
let port = null
let problem = ''

/* ---------- 三个接口 ---------- */
async function status() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return { version: chrome.runtime.getManifest().version, lastUsed: tab?.lastAccessed ?? 0 }
}
const METHODS = { open: extractUrl, current: extractCurrent, status }

async function handle(channel, { id, method, params }) {
  if (method === 'cancel') return jobs.get(id)?.abort()
  const job = new AbortController()
  jobs.set(id, job)
  const send = message => { if (channel === port) channel.postMessage({ id, ...message }) }
  try {
    if (!Object.hasOwn(METHODS, method)) throw new Error('插件不认识这个请求')
    const { output = '', ...result } = await METHODS[method](params, job.signal)
    for (const chunk of output.match(CHUNK) ?? []) send({ chunk })
    send({ result })
  } catch ({ code = 'internal', message }) {
    send({ error: { code, message } })
  } finally {
    jobs.delete(id)
  }
}

/* ---------- 连接 ---------- */
function onDisconnect(channel, since) {
  problem = chrome.runtime.lastError?.message ?? ''
  if (channel === port) port = null
  for (const job of jobs.values()) job.abort()
  if (Date.now() - since > STEADY) connect()
}

async function connect() {
  if (!await isAllowed()) return
  chrome.alarms.onAlarm.addListener(connect) // 同一个函数重复注册只算一次
  if (!await chrome.alarms.get('connect')) await chrome.alarms.create('connect', { periodInMinutes: 0.5 })
  if (port) return
  const channel = port = chrome.runtime.connectNative(HOST)
  const since = Date.now()
  channel.onDisconnect.addListener(() => onDisconnect(channel, since))
  channel.onMessage.addListener(message => handle(channel, message))
}

async function disconnect() {
  if (await isAllowed()) return
  const channel = port
  port = null
  channel?.disconnect()
  for (const job of jobs.values()) job.abort()
}

chrome.runtime.onStartup.addListener(connect)
chrome.runtime.onInstalled.addListener(connect)
chrome.permissions.onAdded.addListener(connect)
chrome.permissions.onRemoved.addListener(disconnect)
chrome.alarms?.onAlarm.addListener(connect)

// 弹窗问连上没有。host 不存在时，Chrome 要过一会儿才报断开
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== 'connect') return false
  connect().then(() => setTimeout(() => reply({ isConnected: Boolean(port), problem }), 400))
  return true
})
