/* ============================================================
 * 让只支持 Node 的 webxtract 能打进浏览器包
 *
 * 上游在加载时用到三样 Node 能力，这里各垫一个最小替身：
 *   node:fs    读 tiny.bin 权重   → 权重直接内嵌进包
 *   node:zlib  解压 HTML 实体表   → 构建时先解好再内嵌
 *   Buffer     base64 / 字节数    → 浏览器自带 API
 * 上游源码一个字不改。
 * ============================================================ */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync } from 'node:zlib'

const entry = fileURLToPath(import.meta.resolve('webxtract'))
const weights = readFileSync(new URL('./tiny.bin', import.meta.resolve('webxtract')))

function decodeEntityTable() {
  const payloads = [...readFileSync(entry, 'utf8').matchAll(/Buffer\.from\("([^"]+)","base64"\)/g)]
  if (payloads.length !== 1) throw new Error(`预期 1 段压缩数据，实际 ${payloads.length} 段：webxtract 的内部结构变了`)
  return brotliDecompressSync(Buffer.from(payloads[0][1], 'base64'))
}

const embed = (name, bytes) => `
  const bytes = Uint8Array.from(atob('${bytes.toString('base64')}'), c => c.charCodeAt(0))
  export const ${name} = () => bytes`

const shims = {
  'node:fs': embed('readFileSync', weights),
  'node:zlib': embed('brotliDecompressSync', decodeEntityTable()),
  'buffer-shim': `
    export const Buffer = {
      from: text => Uint8Array.from(atob(text), c => c.charCodeAt(0)),
      byteLength: text => new TextEncoder().encode(text).length,
    }`,
}

export const webxtractBrowser = {
  name: 'webxtract-browser',
  setup(build) {
    build.initialOptions.inject = ['buffer-shim']
    build.onResolve({ filter: /^(node:fs|node:zlib|buffer-shim)$/ }, ({ path }) => ({ path, namespace: 'shim' }))
    build.onLoad({ filter: /.*/, namespace: 'shim' }, ({ path }) => ({ contents: shims[path] }))
  },
}
