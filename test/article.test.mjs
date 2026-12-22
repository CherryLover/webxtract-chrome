/* ============================================================
 * 本地样本：HTML → webxtract → Markdown → 标准解析器还原
 * ============================================================ */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { marked } from 'marked'
import { extract } from 'webxtract'
import { buildArticle, toFilename } from '../src/article.js'
import { renderPreview } from '../src/popup/preview.js'

const { window } = new JSDOM('')
globalThis.DOMParser = window.DOMParser
globalThis.document = window.document

const url = 'https://example.org/blog/post'
const prose = '我们的爬虫以前每次只写一行，现在一次请求发送五百行，数据库的压力小了很多，整体速度也快了不少。'
const filler = Array.from({ length: 8 }, (_, i) => `<p>第 ${i} 段。${prose}</p>`).join('')
const wrap = (inner, outside = '') => `<html><head><title>为什么要批量写入</title></head><body>
  <nav><a href="/">首页</a><a href="/all">全部文章</a></nav>${outside}
  <article><h1>为什么要批量写入</h1>${filler}${inner}${filler.replaceAll('第', '后')}</article>
  <footer><a href="/about">关于</a></footer></body></html>`

async function run(inner, { outside, images } = {}) {
  const html = wrap(inner, outside)
  const count = new window.DOMParser().parseFromString(html, 'text/html').querySelectorAll('img').length
  const page = { url, base: url, title: '', html, text: '', images: images ?? Array(count).fill(['', '']) }
  const result = await extract(html, { url })
  assert.ok(result.bodyText, '样本应被判定为文章')
  const article = buildArticle(page, result)
  const dom = new JSDOM(marked.parse(article.markdown)).window.document
  return { ...article, dom, all: (selector, read = el => el.textContent) => [...dom.querySelectorAll(selector)].map(read) }
}

test('标题层级、链接、列表、引用、粗斜体', async () => {
  const { all, markdown } = await run(`<h2><a href="#bg">背景</a><a href="#bg">#</a></h2>
    <p>这是<strong>“重点”</strong>后面，还有<em> 斜体 </em>和<a href="../docs/a b(1).html">相对链接</a>，说明写得长一点，方便模型识别成正文段落。</p>
    <ol start="3"><li>第三项内容是关于连接池的配置说明</li><li>第四项内容是关于重试的配置说明<ul><li>嵌套的子项目说明文字</li></ul></li></ol>
    <blockquote><p>引用的一段话，讲的是批量写入带来的好处和代价，需要自己权衡。</p></blockquote>`)
  assert.deepEqual(all('h2', h2 => h2.innerHTML), ['背景'])
  assert.ok(all('strong').includes('“重点”'))
  assert.ok(all('em').includes('斜体'))
  assert.ok(all('a', a => a.getAttribute('href')).includes('https://example.org/docs/a%20b%281%29.html'))
  assert.equal(all('ol', ol => ol.getAttribute('start'))[0], '3')
  assert.equal(all('ol > li > ul > li').length, 1)
  assert.equal(all('blockquote').length, 1)
  assert.equal(markdown.match(/^# /gm).length, 1)
})

test('懒加载、相对地址、跟踪像素、内嵌大图', async () => {
  const { all, markdown } = await run(`
    <p><img src="data:image/gif;base64,R0lGOD" data-src="/img/wechat.png?wx_fmt=png" alt="公众号[图]"></p>
    <p><img src="/static/placeholder.gif" data-original="//cdn.example.org/zhihu.jpg"></p>
    <p><img src="data:image/gif;base64,R0" srcset="/s,w_400.jpg 400w, /s,w_1200.jpg 1200w"></p>
    <picture><source srcset="/p.webp 1x, /p@2x.webp 2x"><img src=""></picture>
    <figure><img src="plain.png" alt="架构"><figcaption>图 1：整体架构</figcaption></figure>
    <p><img src="data:image/gif;base64,R0" class="lazy"><noscript><img src="/noscript.png"></noscript></p>
    <p><img src="https://t.example.org/track.gif" width="1" height="1"></p>
    <p><img alt="截图" src="data:image/png;base64,${'A'.repeat(40000)}"></p>`)
  assert.deepEqual(all('img', img => img.getAttribute('src')), [
    'https://example.org/img/wechat.png?wx_fmt=png', 'https://cdn.example.org/zhihu.jpg', 'https://example.org/s,w_1200.jpg',
    'https://example.org/p@2x.webp', 'https://example.org/blog/plain.png', 'https://example.org/noscript.png',
  ])
  assert.ok(markdown.includes('图 1：整体架构'))
  assert.match(markdown, /〔内嵌图片：截图，约 29 KB，未收录〕/)
  assert.ok(!markdown.includes('AAAA') && !markdown.includes('track.gif'))
})

test('表格：转义、合并单元格、无表头、布局表格', async () => {
  const { all, markdown } = await run(`
    <table><thead><tr><th>方案</th><th>说明</th><th>耗时</th></tr></thead><tbody>
      <tr><td rowspan="2">批量</td><td>a|b<br>第二行</td><td><code>x|y</code></td></tr><tr><td>重试</td><td>5</td></tr>
      <tr><td colspan="2">合计</td><td>9</td></tr></tbody></table>
    <p>${prose}</p>
    <table><tr><td>甲</td><td>1</td></tr><tr><td>乙</td><td>2</td></tr></table>
    <table role="presentation"><tr><td><p>布局表格里的文字，${prose}</p></td><td><p>右栏文字，${prose}</p></td></tr></table>`)
  const rows = all('tr', tr => [...tr.children].map(cell => cell.innerHTML))
  assert.deepEqual(rows, [
    ['方案', '说明', '耗时'], ['批量', 'a|b<br>第二行', '<code>x|y</code>'], ['批量', '重试', '5'], ['合计', '', '9'],
    ['', ''], ['甲', '1'], ['乙', '2'],
  ])
  assert.ok(all('p').some(text => text.startsWith('布局表格里的文字')))
  assert.ok(!markdown.includes('| 布局'))
})

test('代码块语言与缩进、公式、脚注', async () => {
  const { all, dom, markdown, blocks } = await run(`
    <div class="highlight"><table><tr><td><pre>1\n2</pre></td><td><pre><code class="language-Go">func main() {\n\tprintln("\`\`\`")\n}</code></pre></td></tr></table></div>
    <p>公式 <math alttext="a_1*b"><mi>a</mi></math> 是关键，注意这里的说明<sup><a href="#fn1">[1]</a></sup>，需要写得足够长才行。</p>
    <span class="katex-display"><span class="katex"><math display="block"><annotation encoding="application/x-tex">\\sum x</annotation></math></span></span>
    <ol><li id="fn1">脚注内容 <a href="#ref1">↩︎</a></li></ol>`)
  assert.equal(dom.querySelector('pre code').textContent, 'func main() {\n\tprintln("```")\n}\n')
  assert.equal(dom.querySelector('pre code').className, 'language-go')
  assert.ok(markdown.includes('$a_1*b$') && markdown.includes('$$\n\\sum x\n$$'))
  assert.ok(markdown.includes('说明[^1]，') && markdown.endsWith('[^1]: 脚注内容\n'))
  assert.equal(blocks.at(-1).type, 'footnote')
  assert.equal(all('pre').length, 1)
})

test('普通文字不会被误读成 Markdown', async () => {
  const odd = '1. 不是列表 * 星号 * 和 _下划线_ 以及 snake_case、`反引号`、<script>标签</script>、[方括号](不是链接)、&amp;amp; 与 C:\\*'
  const { dom } = await run(`<p>${odd.replaceAll('<', '&lt;')}，${prose}</p><p># 不是标题，${prose}</p><p>- 不是列表，${prose}</p>`)
  const texts = [...dom.querySelectorAll('p')].map(p => p.textContent)
  assert.ok(texts.some(text => text.startsWith(odd.replace('&amp;amp;', '&amp;'))), texts.find(text => text.includes('星号')))
  assert.equal(dom.querySelectorAll('ol,ul,script,em,code').length, 0)
  assert.equal(dom.querySelectorAll('h1').length, 1)
})

test('恶意网页：脚本和危险链接进不了预览', async () => {
  const { blocks, markdown } = await run(`
    <p onclick="alert(1)">点<a href="javascript:alert(1)">这里</a>或<a href=" JaVaScRiPt:alert(2)">那里</a>，还有<a href="data:text/html,x">数据</a>，${prose}</p>
    <p><img src="javascript:alert(3)" onerror="alert(4)"><img src="/ok.png" onerror="alert(5)" alt='"><script>alert(6)</script>'></p>
    <p>&lt;img src=x onerror=alert(7)&gt; ${prose}</p><iframe src="https://evil.example"></iframe><svg><script>alert(8)</script></svg>`)
  const root = document.createElement('div')
  root.append(...renderPreview(blocks))
  assert.equal(root.querySelectorAll('script,iframe,object,embed,svg,style,form').length, 0)
  for (const element of root.querySelectorAll('*')) {
    for (const { name, value } of element.attributes) {
      assert.ok(!name.startsWith('on'), name)
      if (/^(href|src)$/.test(name)) assert.match(value, /^(https?|mailto):/)
    }
  }
  assert.equal(root.querySelectorAll('img').length, 1)
  assert.equal(root.querySelector('img').referrerPolicy, 'no-referrer')
  assert.ok(!/\]\(\s*(javascript|data):/i.test(markdown))
})

test('点击放大的图片、图标与图表', async () => {
  const { all, markdown } = await run(`<button><img src="/zoom.png" alt="放大"><svg viewBox="0 0 256 256"><path/></svg></button>
    <p><svg viewBox="0 0 400 200" aria-label="流程"><text>开始</text></svg></p>`)
  assert.deepEqual(all('img', img => img.getAttribute('src')), ['https://example.org/zoom.png'])
  assert.equal(markdown.match(/〔矢量图[^〕]*〕/g).join(), '〔矢量图：流程，未收录〕')
})

test('剪枝：去掉推荐链接，留下没被模型选中的正文', async () => {
  const { markdown } = await run(`<p>短句<img src="/a.png"></p>
    <div class="related"><h3>相关文章</h3><ul><li><a href="/1">另一篇文章的标题</a></li><li><a href="/2">第二篇文章的标题</a></li></ul></div>`)
  assert.ok(markdown.includes('https://example.org/a.png'))
  assert.equal(markdown.split(prose).length - 1, 16)
})

test('对不上页面结构时退回纯文本并说明', () => {
  const page = { url, base: url, title: '标题', html: '<body><p>别的内容</p></body>', text: '', images: [] }
  const result = buildArticle(page, { title: '标题', authors: [], publishedAt: null, bodyText: `${prose}\n\n${prose}` })
  assert.match(result.notice, /纯文本/)
  assert.equal(result.markdown.split(prose).length - 1, 2)
})

test('文件名去掉系统不允许的字符', () => {
  assert.equal(toFilename('a/b: c?'), 'a b  c.md')
  assert.equal(toFilename('???'), '正文.md')
})
