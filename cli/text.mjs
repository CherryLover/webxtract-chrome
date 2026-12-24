/* ============================================================
 * 进出的文字：socket 上每行一个 JSON；写到终端前先过滤
 * ============================================================ */
import { StringDecoder } from 'node:string_decoder'

/* ---------- socket ---------- */
export const writeLine = (socket, message) => socket.writable && socket.write(`${JSON.stringify(message)}\n`)

export function readLines(socket, onMessage, limit = Infinity) {
  const decoder = new StringDecoder('utf8')
  let rest = ''
  socket.on('data', data => {
    const lines = (rest + decoder.write(data)).split('\n')
    rest = lines.pop()
    if (rest.length > limit) return socket.destroy()
    for (const line of lines) {
      let message
      try { message = JSON.parse(line) } catch { return socket.destroy() }
      onMessage(message)
    }
  })
}

/* ---------- 终端：网页内容不可信，去掉会操纵终端的控制字符 ---------- */
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g // 留下制表符和换行
const escape = char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`

export const cleanLine = text => text.replace(/\s*\n\s*/g, ' ').replace(CONTROL, '')

const COMPOSE = {
  markdown: outputs => outputs.join('\n---\n\n').replace(CONTROL, ''),
  // JSON 里换成转义写法，内容不变，仍然合法
  json: (outputs, isMany) => (isMany ? `[\n${outputs.map(output => output.trim()).join(',\n')}\n]\n` : outputs.join('')).replace(CONTROL, escape),
}
export const compose = (outputs, format, isMany) => COMPOSE[format](outputs, isMany)
