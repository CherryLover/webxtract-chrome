/* ============================================================
 * Chrome 启动的本机 host：在插件和命令行之间转发，不看内容
 *
 *   插件  ⇄  标准输入输出（4 字节长度 + JSON）
 *   命令  ⇄  Unix socket，仅当前用户可连（每行一个 JSON）
 *
 * 每个 Chrome 配置文件各起一个 host，socket 用进程号命名。
 * ============================================================ */
import { chmodSync, mkdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { endianness } from 'node:os'
import { join } from 'node:path'
import { SOCKETS } from './paths.mjs'
import { readLines, writeLine } from './text.mjs'

const MAX_REQUEST = 64 * 1024 // Chrome 只收 1 MB 以内的消息，请求里只有网址，远用不到
const isLittle = endianness() === 'LE'
const clients = new Map() // 请求编号 → 发起它的连接和它自己的编号
let lastId = 0

/* ---------- 插件一侧 ---------- */
function toChrome(message) {
  const body = Buffer.from(JSON.stringify(message))
  const head = Buffer.alloc(4)
  isLittle ? head.writeUInt32LE(body.length) : head.writeUInt32BE(body.length)
  process.stdout.write(Buffer.concat([head, body]))
}

function fromChrome({ id, ...message }) {
  const client = clients.get(id)
  if (!client) return
  writeLine(client.socket, { id: client.id, ...message })
  if (!('chunk' in message)) clients.delete(id)
}

let pending = Buffer.alloc(0)
process.stdin.on('data', data => {
  pending = Buffer.concat([pending, data])
  while (pending.length >= 4) {
    const end = 4 + (isLittle ? pending.readUInt32LE() : pending.readUInt32BE())
    if (pending.length < end) return
    fromChrome(JSON.parse(pending.subarray(4, end)))
    pending = pending.subarray(end)
  }
})

/* ---------- 命令一侧 ---------- */
function onRequest(socket, { id, method, params }) {
  clients.set(++lastId, { socket, id })
  toChrome({ id: lastId, method, params })
}

// 命令退出、被中断：它没做完的都取消，插件会关掉标签页
function onLeave(socket) {
  for (const [id, client] of clients) {
    if (client.socket !== socket) continue
    clients.delete(id)
    toChrome({ id, method: 'cancel' })
  }
}

const server = createServer(socket => {
  readLines(socket, request => onRequest(socket, request), MAX_REQUEST)
  socket.on('error', () => socket.destroy())
  socket.on('close', () => onLeave(socket))
})

process.umask(0o077)
mkdirSync(SOCKETS, { recursive: true, mode: 0o700 })
const path = join(SOCKETS, `${process.pid}.sock`)
rmSync(path, { force: true })
server.listen(path, () => chmodSync(path, 0o600))

/* ---------- Chrome 断开就退出 ---------- */
process.on('exit', () => rmSync(path, { force: true }))
for (const event of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(event, () => process.exit())
process.stdin.on('end', () => process.exit())
process.stdout.on('error', () => process.exit())
