/* ============================================================
 * 清理：杂项要去掉，看着像杂项的正文要留下
 * ============================================================ */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prose, run, title } from './sample.mjs'

const links = (count, word) => Array.from({ length: count }, (_, i) => `<li><a href="/p/${i}">${word}第 ${i} 篇的标题写在这里</a></li>`).join('')

/* ---------- 该去掉的 ---------- */
test('去掉按钮、分享、面包屑、重复标题、信息行', async () => {
  const { markdown } = await run('<p><button>复制链接</button></p><div role="button">展开全文</div>', {
    lead: `<div><a href="/">首页</a> &gt; <a href="/t">技术</a> &gt; <a href="/t/db">数据库</a></div><h2>${title}</h2>`,
    tail: '<div><span>分享到</span> <a href="https://weibo.com/s">微博</a> <a href="https://x.com/s">Twitter</a></div>',
  })
  for (const junk of ['复制链接', '展开全文', '数据库](', '分享到', '微博']) assert.ok(!markdown.includes(junk), junk)
  assert.equal(markdown.split(title).length - 1, 1)
})

test('去掉目录、合集列表、相关文章和页脚', async () => {
  const { markdown } = await run(`<h2 id="a">小节甲</h2><p>${prose}</p>`, {
    lead: `<div><p>合集 - 数据库</p><ul>${links(9, '合集')}</ul></div>`,
    tail: `<h3>相关文章</h3><ul>${links(5, '相关')}</ul><footer>版权所有</footer>`,
  })
  for (const junk of ['合集第', '相关文章', '相关第', '版权所有']) assert.ok(!markdown.includes(junk), junk)
  assert.ok(markdown.includes('## 小节甲'))
  const toc = await run('<ul><li><a href="#a">小节甲在这里</a></li><li><a href="#b">小节乙在这里</a></li><li><a href="#c">小节丙在这里</a></li></ul>')
  assert.ok(!toc.markdown.includes('小节乙'))
})

test('去掉标题旁的「编辑」和锚点文字', async () => {
  const edit = '<span><span>[</span><a href="/w?action=edit">编辑</a><span>]</span></span>'
  const { markdown, all } = await run(`<h2>历史${edit}</h2><p>${prose}</p><div><h2>现状</h2>${edit}</div><p>${prose}</p>
    <h2>展望<a href="#z">复制链接</a></h2><p>${prose}</p>`)
  assert.deepEqual(all('h2'), ['历史', '现状', '展望'])
  assert.ok(!markdown.includes('编辑') && !markdown.includes('复制链接'))
})

/* ---------- 不能误删的 ---------- */
test('折叠面板：标题是按钮，内容可能很短、可能藏着', async () => {
  const { markdown } = await run(`<h2>常见问题</h2>
    <h3><button aria-expanded="false" aria-controls="p1">支持离线使用吗？</button></h3><div id="p1" role="region" data-wx-hidden="">支持。</div>
    <h3><button aria-expanded="true" aria-controls="p2">会不会上传网页？</button></h3><div id="p2" role="region"><p>不会，${prose}</p></div>
    <details><summary>怎么卸载？</summary><p>右键图标移除。</p></details>`)
  for (const text of ['支持离线使用吗？', '支持。', '会不会上传网页？', '不会，', '怎么卸载？', '右键图标移除。']) assert.ok(markdown.includes(text), text)
})

test('正文里的链接列表、参考文献、脚注', async () => {
  const { markdown, json } = await run(`<p>推荐几个工具：</p><ul>${links(6, '工具')}</ul><p>更多细节见脚注<sup><a href="#fn1">1</a></sup>，${prose}</p>`, {
    tail: `<h2>参考文献</h2><ol>${links(4, '文献')}</ol><ol><li id="fn1">注释内容 <a href="#r1">↩</a></li></ol>`,
  })
  assert.equal(markdown.match(/工具第/g).length, 6)
  assert.ok(markdown.includes('## 参考文献'))
  assert.equal(markdown.match(/文献第/g).length, 4)
  assert.equal(json.content.filter(block => block.type === 'footnote').length, 1)
})

test('以列表为主的文章', async () => {
  const items = Array.from({ length: 30 }, (_, i) => `<li><a href="https://site${i}.example.com/">项目 ${i}</a>：第 ${i} 个工具，用来处理批量写入的数据</li>`).join('')
  const { markdown } = await run(`<h2>工具清单</h2><ul>${items}</ul>`)
  assert.equal(markdown.match(/^- \[项目 \d+\]/gm).length, 30)
})

test('短标题、短句、代码、图片说明', async () => {
  const { markdown } = await run(`<h2>一、分享</h2><p>好。</p><pre><code>copy link</code></pre>
    <figure><img src="/a.png"><figcaption>相关文章的截图</figcaption></figure>`)
  for (const text of ['## 一、分享', '好。', 'copy link', '相关文章的截图']) assert.ok(markdown.includes(text), text)
})
