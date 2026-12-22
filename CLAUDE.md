# webxtract-chrome

点图标 → 读当前页 DOM → 本地跑 webxtract → 正文转 Markdown 进剪贴板。Manifest V3，无后台、无存储。

```
src/
  manifest.json    权限只有 activeTab / scripting / clipboardWrite
  page.js          当前标签页 → 文章；唯一接触 chrome.* 和 webxtract 的地方
  article.js       总装：快照 + 模型结果 → 语法树、Markdown、提示语；核对有没有丢段
  content/         正文在哪
    text.js          文字度量与查找，其余模块共用
    locate.js        模型给的纯文本 → DOM 节点与正文容器
    notes.js         脚注角标 ↔ 注释条目
    prune.js         剪掉正文以外的节点
  markdown/        正文怎么写
    parse.js         DOM → 语法树
    image.js table.js code.js   图片地址 / 表格 / 代码与公式
    tree.js          语法树的合并、修整、取文字
    print.js         语法树 → Markdown
  popup/           弹窗：popup.html/css/js，preview.js 是语法树 → 预览
  icons/           icon.svg 是源文件，PNG 由它导出
scripts/
  build.mjs              src → dist
  webxtract-browser.mjs  esbuild 插件，给 webxtract 垫 node:fs / node:zlib / Buffer
test/
  parity.test.mjs        打包版与 Node 原版逐字段对照
  article.test.mjs       本地样本 → Markdown → marked 还原
```

依赖方向：`popup → page → article → content / markdown`。`popup/preview.js` 只认语法树。
`content` 与 `markdown` 之间只有两处借用：`prune → table.isDataTable`，`parse → notes.isBacklink`。

## 决策

- **语法树是唯一的真相**：复制、下载、「原文」是同一个字符串，「预览」由同一棵树生成，不会各说各话。
- **模型定正文，DOM 定结构**：webxtract 只返回文字。`locate` 按顺序把文字对回节点，求出装下九成正文的最小容器。容器里没被模型选中的图片、表格、代码、标题、脚注和成段文字也保留。
- **不能静默丢内容**：`article.js` 逐个文本节点核对。少量缺段附在文末并提示，超过一成就整篇退回纯文本并提示。
- **不写站点专用规则**：只用标签语义、链接占比、文字量判断。
- **预览的安全边界**：网页 HTML 只进惰性的 DOMParser 文档；预览只用 createElement / textContent，地址在解析时限定为 http(s) / mailto。不要改成 innerHTML。
- **预览懒建**：图片会联网，所以切过去才建，带 `no-referrer` 和 `loading=lazy`。
- **为什么要打包**：npm 上的 webxtract 0.0.3 只有 Node 入口，构建时把权重和实体表内嵌，上游源码不改。
- **版本锁死 0.0.3**：垫片依赖上游内部结构。升级后先跑 `npm test`，结构变了构建会直接报错。
- **整页文字兜底**：webxtract 判定「不是文章」时正文恒为 null，所以退回 `innerText`，并在界面说明。
- **面板高度 250px**：Chrome 弹窗最高 600px，小窗口更矮，再高会截掉底部按钮。

## 变更

- 0.2.0 输出改为 Markdown；弹窗加「原文 / 预览」标签；按正文边界去掉首尾杂项。
- 0.1.0 首版。
