# webxtract-chrome

点一下 Chrome 工具栏图标，当前网页的正文就以 Markdown 进剪贴板，图片、表格、标题、链接、列表、代码块都保留。弹窗里可以在「原文」（Markdown 源码）和「预览」（渲染效果）之间切换。

正文识别由 [webxtract](https://github.com/taehnkim/webxtract)（作者 [Tae Kim](https://taekim.dev)，MIT 许可）完成。它是一个很小的机器学习模型，直接在浏览器里跑，网页内容不会发给任何服务器。

## 安装

需要 Node.js 20 以上、Chrome 120 以上。

```sh
git clone https://github.com/CherryLover/webxtract-chrome.git
cd webxtract-chrome
npm ci
npm run build
```

1. 打开 `chrome://extensions`，打开右上角的「开发者模式」。
2. 点「加载已解压的扩展程序」，选择项目里的 `dist` 文件夹。
3. 在工具栏的拼图菜单里把「webxtract 正文提取」固定出来。

更新时执行 `git pull && npm ci && npm run build`，再到 `chrome://extensions` 点插件的刷新按钮。

## 使用

- 点图标：提取并自动复制 Markdown，开头带标题、作者、日期和原文链接。
- 「原文」：看到的就是复制和下载的内容。
- 「预览」：看渲染效果，公式显示为 TeX 源码。
- 「复制 Markdown」「下载 .md」：同一份内容。

页面不像文章时（比如首页、列表页），会改为复制整页可见文字，并在弹窗里说明。

### 什么时候会联网

提取和复制不联网。只有切到「预览」时，浏览器会去图片所在的网站加载图片，滚动到哪张才加载哪张，并且不带来源页面。有些网站禁止外部引用，图片会显示「图片加载失败」，Markdown 里的地址仍然是对的。

### 转换规则

- 图片：优先取懒加载的真实地址，相对地址补全。直接内嵌在网页里的大图（data:）没有地址可写，会留下「〔内嵌图片…未收录〕」。
- 表格：纵向合并的单元格每行重复内容，横向合并的只写一次；没有表头的表格补一行空表头；只用来排版的表格按普通段落处理。
- 脚注转成 `[^1]`，公式转成 `$…$` 或 `$$…$$`（页面里能找到 TeX 源码时）。

## 已知限制

- webxtract 还是 alpha 版，训练数据以英文工程文章为主。实测的中英文文章正文基本完整，但开头或结尾仍可能混入面包屑、相关文章之类的内容。
- `chrome://` 页面、Chrome 应用商店等，浏览器不允许任何扩展读取。
- 不读取 iframe 和 Shadow DOM 里的内容；还没滚动加载出来的部分也拿不到。
- 用 SVG、Canvas 画的图不会导出。

## 权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 只在你点图标时读取当前这一个标签页 |
| `scripting` | 取出页面的 HTML |
| `clipboardWrite` | 自动复制 Markdown |

## 开发

`npm test` 检查两件事：打包后的模型与 Node 原版逐字段一致；本地样本转出的 Markdown 能被标准解析器正确还原，恶意网页进不了预览。`jsdom` 和 `marked` 只用于测试，不进构建产物。

## 许可

MIT。webxtract 及其依赖的许可声明随构建产物一起放在 `dist` 里。
