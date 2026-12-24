中文 | [English](README.en.md)

# webxtract-chrome

点一下 Chrome 工具栏图标，当前网页的正文就进剪贴板，图片、表格、标题、链接、列表、代码块都保留，按钮、分享、面包屑、目录、相关文章这类杂项会去掉。返回格式可选 Markdown 或 JSON。

正文识别和 Markdown 转换由 [webxtract](https://github.com/taehnkim/webxtract)（作者 [Tae Kim](https://taekim.dev)，MIT 许可）完成。它是一个很小的机器学习模型，直接在浏览器里跑，网页内容不会发给任何服务器。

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

- 点图标：提取正文，并按所选格式自动复制。
- 「Markdown / JSON」：切换返回格式，切换后立即复制新格式。选择会记住，下次点图标直接用。
- 「原文」：看到的就是复制和下载的内容。
- 「预览」：看渲染效果，两种格式下一样，公式显示为 TeX 源码。
- 「复制」「下载」：跟随所选格式，下载得到 `.md` 或 `.json`。

Markdown 只有一级标题和正文。作者、日期显示在弹窗顶部，也在 JSON 字段里。

页面不像文章、也找不到成段正文时（比如首页、列表页），会转换整个页面，并在弹窗里说明。

## 命令行

在终端里给一个网址，用你自己的 Chrome 打开它，把正文送回终端。结果和点图标一样，登录过的网站也能抓。支持 macOS 和 Linux 上的 Chrome。

### 第一次使用

1. 在项目目录运行 `node cli/main.mjs install`。它会登记到 Chrome，并把 `webxtract-chrome` 命令装到 `~/.local/bin`。
2. 打开 `chrome://extensions`，点插件的刷新按钮（没装过就按上面的步骤安装）。
3. 点插件图标，打开「允许命令行控制」，在 Chrome 的提示里点允许。
4. 运行 `webxtract-chrome status`，看到「已连上」就可以用了。

> **打开开关前请知道**：你在本机运行的任何程序，都能通过它让 Chrome 打开网页，并读到你登录后才看得到的内容。不需要时在弹窗里关掉，权限会一并收回。

### 用法

```sh
webxtract-chrome https://example.com/post                  # Markdown 到标准输出
webxtract-chrome https://example.com/post --format json
webxtract-chrome https://example.com/post --out post.md
webxtract-chrome https://example.com/a https://example.com/b
webxtract-chrome --current                                 # 正在看的标签页
```

| 命令 | 说明 |
| --- | --- |
| `install` | 登记到 Chrome，并安装本命令 |
| `status` | 检查连接，说明卡在哪一步 |
| `uninstall` | 移除 `install` 写入的文件 |

| 选项 | 说明 |
| --- | --- |
| `--format md\|json` | 输出格式，默认 `md`。多个网址时，Markdown 用 `---` 隔开，JSON 是一个数组 |
| `--out <文件>` | 写到文件，不写标准输出 |
| `--timeout <秒>` | 每个网页最多等多久，默认 30，最长 600 |
| `--current` | 抓正在看的标签页，不新开 |
| `--keep` | 抓完不关标签页 |
| `--user-data-dir <目录>` | 只用于 `install`：Chrome 数据目录不在标准位置时指定 |
| `--bin-dir <目录>` | 只用于 `install`：命令装到哪，默认 `~/.local/bin` |
| `-h`、`--help` | 显示帮助 |
| `-v`、`--version` | 显示版本 |

标准输出只有正文，进度和错误走标准错误。退出码：`0` 成功，`1` 有网页没抓到，`2` 参数写错，`3` 没连上插件，`130` 被 Ctrl+C 中断。

### 它怎么打开网页

- 在后台标签页打开，不切走你正在看的页面。抓完、失败、超时或按 Ctrl+C，都只关掉自己开的那个。
- 等网页加载完，并且文字不再增加，再提取。
- 404、登录页、人机验证页、PDF 和其他非网页内容会报错，不会当成正文返回。它不会替你登录或通过验证。
- 下载链接会报错，但文件照样会被 Chrome 下载。
- 不动剪贴板。
- 有些网页要显示在眼前才渲染，后台打开会缺内容。这时先在 Chrome 里打开它，再用 `--current`。
- 几个 Chrome 配置文件都打开了开关时，用最近用过的那个。

### 什么时候会联网

点图标时，提取和复制不联网。只有切到「预览」时，浏览器会去图片所在的网站加载图片，滚动到哪张才加载哪张，并且不带来源页面。有些网站禁止外部引用，图片会显示「图片加载失败」，Markdown 里的地址仍然是对的。

### 转换规则

- 图片：优先取懒加载的真实地址，相对地址补全。直接内嵌在网页里的图片（data:）没有地址可写，不会收录。
- 表格：纵向合并的单元格每行重复内容，横向合并的只写一次。
- 脚注转成 `[^1]`，公式转成 `$…$` 或 `$$…$$`（页面里能找到 TeX 源码时）。

## JSON 结构

```json
{
  "schemaVersion": 1,
  "url": "https://example.org/blog/post",
  "title": "为什么要批量写入",
  "authors": ["张三"],
  "publishedAt": "2026-05-04",
  "isArticle": true,
  "fallback": null,
  "content": [
    { "type": "heading", "level": 2, "text": "方案", "markdown": "方案" },
    { "type": "paragraph", "text": "先看文档。", "markdown": "先看[文档](https://example.org/doc)。" },
    { "type": "image", "url": "https://example.org/a.png", "alt": "架构", "caption": "图 1", "link": null },
    { "type": "table", "headers": ["名称", "值"], "rows": [["甲", "1"]], "markdown": "| 名称 | 值 |\n| --- | --- |\n| 甲 | 1 |" }
  ],
  "images": [
    { "url": "https://example.org/a.png", "alt": "架构", "caption": "图 1", "link": null }
  ]
}
```

顶层字段始终都在，识别不到时是 `null` 或空数组。

| 字段 | 说明 |
| --- | --- |
| `schemaVersion` | 结构版本，字段有不兼容改动时加一 |
| `isArticle` | webxtract 是否认为这是文章 |
| `fallback` | 正常为 `null`；走兜底时是 `{ reason, message }`，`reason` 为 `not-article`（不像文章，内容可能混有菜单和按钮）或 `structure-mismatch`（正文对不上页面结构，内容是纯文本） |
| `content` | 按阅读顺序排列的内容块，不含文章标题 |
| `images` | 全文图片清单，包括夹在段落和表格里的小图 |

内容块：

| `type` | 其余字段 |
| --- | --- |
| `heading` | `level`（1–6）、`text`、`markdown` |
| `paragraph` | `text`、`markdown` |
| `list` | `ordered`、`start`（无序时为 `null`）、`items`：每项有 `text`、`markdown`、`checked`（不是待办项时为 `null`）、`content`（嵌套的列表和其他块） |
| `quote` | `content` |
| `code` | `language`、`text` |
| `image` | `url`、`alt`、`caption`、`link`（图片点开的地址） |
| `table` | `headers`（没有表头时为空数组）、`rows`（单元格纯文字）、`markdown` |
| `math` | `text`（TeX 源码）；行内公式留在段落文字里 |
| `divider` | 无 |
| `footnote` | `id`、`content`；正文引用处写作 `[^id]` |

`text` 是纯文字，`markdown` 保留链接、粗斜体和行内图片。

## 已知限制

- webxtract 还是 alpha 版，训练数据以英文工程文章为主。清理杂项时拿不准的会保留，所以偶尔还会混进广告或作者简介：比如模型把广告当成了正文，插件不会删。
- `chrome://` 页面、Chrome 应用商店等，浏览器不允许任何扩展读取。
- 不读取 iframe 和 Shadow DOM 里的内容；还没滚动加载出来的部分也拿不到。
- 用 SVG、Canvas 画的图不保证能导出。
- 以 `# `、`- `、`1. ` 开头的普通段落不会转义，会被当成标题或列表；正文里写成文字的 `&amp;` 会变成 `&`。
- 中文里的链接前后会多一个空格。
- 作者和日期由 webxtract 识别，会有认不出或认错的时候。

## 权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 只在你点图标时读取当前这一个标签页 |
| `scripting` | 取出页面的 HTML |
| `clipboardWrite` | 自动复制结果 |

下面这些是可选权限，默认没有。打开「允许命令行控制」时才申请，关掉就收回：

| 权限 | 用途 |
| --- | --- |
| `nativeMessaging` | 和本机的命令行程序通信 |
| 所有 http / https 网站 | 读取命令行让它打开的网页 |
| `offscreen` | 在后台解析网页 |
| `alarms` | 连接断开后自动重连 |

命令行只能做三件事：打开网址并提取、提取当前页、查询状态。通信走本机的 socket 文件，只有你自己的用户能访问，不开网络端口。

格式选择记在扩展自己页面的 localStorage 里，不需要存储权限。

## 开发

`npm test` 检查：构建时改过的 webxtract 与原版选出的正文一致；本地样本转出的 Markdown 和 JSON 正确，杂项被去掉、相似的正文没有误删，恶意网页进不了预览；命令行的参数、帮助、转发和错误判断正确。`jsdom` 和 `marked` 只用于测试，不进构建产物。

## 许可

MIT。webxtract 及其依赖的许可声明随构建产物一起放在 `dist` 里。
