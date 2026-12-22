/* ============================================================
 * JSON：结构稳定，数量和 Markdown 对得上
 * ============================================================ */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildArticle } from '../src/article.js'
import { prose, run, title, url } from './sample.mjs'

const KEYS = ['schemaVersion', 'url', 'title', 'authors', 'publishedAt', 'isArticle', 'fallback', 'content', 'images']

test('每种块的字段', async () => {
  const { json, all } = await run(`<h2>方案</h2><p>先看<strong>重点</strong>和<a href="/doc">文档</a>，${prose}</p>
    <ol start="2"><li>外层说明文字<ul><li>内层说明文字</li></ul></li></ol><blockquote><p>引用，${prose}</p></blockquote>
    <pre><code class="language-go">a := 1\n\tb()</code></pre><figure><img src="/a.png" alt="架构"><figcaption>图 1</figcaption></figure>
    <table><tr><th>名称</th><th>值</th></tr><tr><td>甲|乙</td><td>1</td></tr></table>
    <span class="katex-display"><math display="block"><annotation encoding="application/x-tex">\\sum x</annotation></math></span>`)
  assert.deepEqual(Object.keys(json), KEYS)
  assert.equal(json.schemaVersion, 1)
  assert.equal(json.title, title)
  assert.equal(json.publishedAt, null)
  assert.equal(json.fallback, null)
  assert.ok(Array.isArray(json.authors) && json.isArticle)
  const pick = type => json.content.find(block => block.type === type)
  assert.deepEqual(pick('heading'), { type: 'heading', level: 2, text: '方案', markdown: '方案' })
  const paragraph = json.content.find(block => block.text?.startsWith('先看'))
  assert.equal(paragraph.text, `先看重点和文档，${prose}`)
  assert.ok(paragraph.markdown.startsWith('先看**重点**和[文档](https://example.org/doc)'))
  const [item] = pick('list').items
  assert.deepEqual([pick('list').ordered, pick('list').start, item.text], [true, 2, '外层说明文字'])
  assert.equal(item.content[0].items[0].text, '内层说明文字')
  assert.equal(pick('quote').content[0].type, 'paragraph')
  assert.deepEqual(pick('code'), { type: 'code', language: 'go', text: 'a := 1\n\tb()' })
  assert.deepEqual(pick('image'), { type: 'image', url: 'https://example.org/a.png', alt: '架构', caption: '图 1', link: null })
  assert.deepEqual([pick('table').headers, pick('table').rows], [['名称', '值'], [['甲|乙', '1']]])
  assert.deepEqual(pick('math'), { type: 'math', text: '\\sum x' })
  assert.deepEqual(json.images.map(image => image.url), all('img', img => img.src))
})

test('退回纯文本、非文章页也是合法 JSON', () => {
  const page = { url, base: url, title: '标题', html: '<body><p>别的内容</p></body>', text: '首页\n登录' }
  const jsonOf = result => JSON.parse(buildArticle(page, { title: '标题', authors: [], publishedAt: null, ...result }).outputs.json)
  const mismatch = jsonOf({ isArticle: true, bodyText: `${prose}\n\n${prose}` })
  const plain = jsonOf({ isArticle: false, bodyText: null })
  assert.deepEqual([mismatch.fallback.reason, mismatch.content.length], ['structure-mismatch', 2])
  assert.deepEqual([plain.fallback.reason, plain.isArticle, plain.content[0].text], ['not-article', false, '首页\n登录'])
  for (const json of [mismatch, plain]) assert.deepEqual(Object.keys(json), KEYS)
})
