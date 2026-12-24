/* ============================================================
 * 连到插件：找出活着的 host，发请求，把分块拼回来
 * ============================================================ */
import { readdirSync, rmSync } from 'node:fs'
import { createConnection } from 'node:net'
import { join } from 'node:path'
import { SOCKETS } from './paths.mjs'
import { readLines, writeLine } from './text.mjs'

const ANSWER = 3000 // 状态请求最多等这么久

export class Failure extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function createClient(socket) {
  const calls = new Map()
  let lastId = 0
  readLines(socket, ({ id, chunk, result, error }) => {
    const call = calls.get(id)
    if (!call) return
    if (chunk !== undefined) return call.chunks.push(chunk)
    calls.delete(id)
    error ? call.reject(new Failure(error.code, error.message)) : call.resolve({ ...result, output: call.chunks.join('') })
  })
  socket.on('close', () => {
    for (const { reject } of calls.values()) reject(new Failure('disconnected', '和插件的连接断了，可能是 Chrome 退出或插件被刷新'))
  })
  return {
    close: () => socket.destroy(),
    call: (method, params = {}) => new Promise((resolve, reject) => {
      if (socket.destroyed) return reject(new Failure('disconnected', '和插件的连接断了'))
      calls.set(++lastId, { resolve, reject, chunks: [] })
      writeLine(socket, { id: lastId, method, params })
    }),
  }
}

const open = path => new Promise(resolve => {
  const socket = createConnection(path)
  socket.once('connect', () => resolve(createClient(socket)))
  socket.on('error', ({ code }) => {
    if (code === 'ECONNREFUSED') rmSync(path, { force: true }) // host 没来得及清理就没了
    resolve(null)
  })
})

async function greet(client) {
  const late = new Promise(resolve => setTimeout(resolve, ANSWER, null).unref())
  const status = await Promise.race([client.call('status').catch(() => null), late])
  if (!status) client.close()
  return status && { ...client, ...status }
}

const socketFiles = () => { try { return readdirSync(SOCKETS).filter(name => name.endsWith('.sock')) } catch { return [] } }

// 每个打开了开关的 Chrome 配置文件一条连接，最近用过的排在前面
export async function connectAll() {
  const clients = await Promise.all(socketFiles().map(name => open(join(SOCKETS, name))))
  const greeted = await Promise.all(clients.filter(Boolean).map(greet))
  return greeted.filter(Boolean).sort((a, b) => b.lastUsed - a.lastUsed)
}
