/* ============================================================
 * 打包后的 webxtract 必须和 Node 原版逐字段一致
 * ============================================================ */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'
import { build } from 'esbuild'
import * as original from 'webxtract'
import { toFilename } from '../src/markdown.js'
import { webxtractBrowser } from '../scripts/webxtract-browser.mjs'

// 沙箱里没有 Buffer / process / require，等同浏览器环境
async function loadBundled() {
  const { outputFiles: [{ text }] } = await build({
    stdin: { contents: `export * from 'webxtract'`, resolveDir: import.meta.dirname },
    bundle: true, write: false, format: 'iife', globalName: 'bundled',
    define: { 'import.meta.url': '"https://extension.invalid/"' }, plugins: [webxtractBrowser],
  })
  return vm.runInNewContext(`${text};bundled`, { atob, TextEncoder, URL })
}

const page = (title, line) => `<html><head><title>${title}</title></head><body><nav><a href="/">Home</a></nav>
  <article><h1>${title}</h1><p class="byline">By Tae Kim</p><time datetime="2026-05-04">May 4, 2026</time>
  ${Array.from({ length: 9 }, (_, i) => `<p>${i} ${line.repeat(3)}</p>`).join('')}</article><footer>&copy; Share</footer></body></html>`

const pages = {
  英文: page('Why we batched our writes', 'Our crawler used to write one row at a time &mdash; now it sends 500 rows. '),
  中文: page('为什么要批量写入', '我们的爬虫以前每次只写一行，现在一次请求发送五百行，速度快了很多。'),
  非文章: '<html><body><button>登录</button></body></html>',
}

const bundled = await loadBundled()
for (const [name, html] of Object.entries(pages)) {
  test(`打包版与原版一致：${name}`, async () => {
    const options = { url: 'https://example.org/post' }
    const [actual, expected] = await Promise.all([bundled, original].map(lib => lib.extract(html, options)))
    assert.equal(JSON.stringify(actual), JSON.stringify(expected))
    assert.equal(expected.isArticle, name !== '非文章')
  })
}

test('文件名去掉系统不允许的字符', () => {
  assert.equal(toFilename('a/b: c?'), 'a b  c.md')
  assert.equal(toFilename('???'), '正文.md')
})
