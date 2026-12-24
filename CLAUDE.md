# webxtract-chrome

点图标 → 读当前页 DOM → 定正文区、去杂项 → webxtract 转换 → 按所选格式（Markdown / JSON）进剪贴板。也可以由命令行触发，结果送回终端。Manifest V3，无存储权限。

```
src/
  manifest.json    权限只有 activeTab / scripting / clipboardWrite
  page.js          标签页 → 带标注的快照，点图标和命令行共用
  article.js       总装：webxtract 跑两遍，得到两种输出和提示语
  json.js          webxtract 的 HTML → JSON，结构见 README
  region/          哪些内容是正文
    index.js         总装：快照 + 模型结果 → 一段干净的 HTML
    text.js          文字度量与查找，其余模块共用
    facts.js         标题：去掉站名和附加文字，认出重复
    locate.js        模型给的纯文本 → DOM 节点与正文容器
    prune.js         剪掉容器以外的节点，补上封面图和导语
    clutter.js       杂项的判据，每条返回理由
    clean.js         按判据清理容器以内，并记录删了什么
    adapt.js         绕开 webxtract 会丢内容的规则
  popup/           弹窗：popup.html/css/js，preview.js 是 webxtract 的 HTML → 预览，access.js 是命令行开关
  remote/          命令行触发的抓取，开关打开才工作
    access.js        开关对应的那组可选权限
    background.js    service worker：和本机 host 保持连接，分发请求
    jobs.js          一次抓取：开标签页、排队、离屏提取、关标签页
    load.js          等网页稳定
    judge.js         认出错误页、登录页、验证页
    offscreen.*      service worker 没有 DOMParser，提取在这里跑
  icons/           icon.svg 是源文件，PNG 由它导出
cli/               命令行，只用 Node 自带模块
  main.mjs         入口：参数、抓取、子命令
  help.mjs         命令、选项、退出码的唯一定义，也生成帮助
  client.mjs       连 socket，发请求，拼回分块
  host.mjs         Chrome 启动的转发程序
  text.mjs         socket 上的格式，终端输出过滤
  setup.mjs        install / uninstall
  diagnose.mjs     连不上时找出卡在哪一步
  paths.mjs        文件位置、扩展 ID
scripts/
  build.mjs              src → dist
  webxtract-region.mjs   esbuild 插件，改 webxtract 的两处内部行为
test/
  bundle.mjs             用同一个插件打包，测试和弹窗跑的是同一份代码
  sample.mjs             测试共用的样本网页与流程
  article.test.mjs       本地样本 → Markdown → marked 还原；补丁与原版对照
  clean.test.mjs         杂项要去掉，像杂项的正文要留下
  json.test.mjs          JSON 字段与数量
  cli.test.mjs           参数、帮助、转发、错误页判断
```

依赖方向：`popup / remote → page、article`，`article → region / json`。`cli` 和插件之间只有消息，没有代码依赖。`json.js` 和 `preview.js` 只读 webxtract 转出的 HTML。

## 决策

- **上游能做的交给上游**：Markdown、图片地址、代码块、公式、脚注都由 webxtract 转换，这里只决定哪些内容是正文。加规则前先看上游是不是已经处理了；升级上游后，逐条停用现有规则，在真实页面上没有作用的就删。
- **为什么跑两遍**：第一遍在整页上认出标题、作者、日期和正文段落，第二遍只转换定好的正文区。直接用上游 0.0.6 的 Markdown，会丢小标题、列表项和图片，每三个页面里约有一个丢得明显。
- **为什么要改上游**：上游转换时只保留模型选中的段落，判定不是文章时又不给正文，两处都没有公开选项。改动在 `scripts/webxtract-region.mjs`，找不到原文构建会直接报错。版本因此锁死 0.0.6；上游提供选项后就该删掉。
- **模型定正文，DOM 定结构**：`locate` 按顺序把文字对回节点，求出装下九成正文的最小容器。容器里没被模型选中的图片、表格、代码、标题和成段文字也保留。
- **清理宁少勿多**：模型选中的成段正文不删。正文中间的链接列表不删，除非每一条都指向本页（目录）。每次删除都带理由（`article.region.removed`），回归时逐条看。
- **一份 HTML 出三种结果**：Markdown、JSON、预览来自同一次转换；复制、下载、「原文」是同一个字符串。改 JSON 字段要同步两份 README（`README.md`、`README.en.md`），不兼容时加 `SCHEMA_VERSION`。
- **标注只在快照里**：是否可见、图片显示宽度要在真实页面里量，写成克隆副本上的 `data-wx-*`，不改动网页，喂模型前去掉。
- **不写站点专用规则**：只用标签语义、可见性、链接占比、位置、通用界面用语判断。
- **标着「广告」的卡片不删**：模型常把广告正文当成文章，只删得掉「广告」二字，读者反而分不清。
- **格式记在 localStorage**：弹窗是扩展自己的页面，用不着 storage 权限。
- **预览的安全边界**：webxtract 的 HTML 来自网页，不可信，只进惰性的 DOMParser 文档；预览按标签名单用 createElement 重建，地址只收 http(s) / mailto。不要改成 innerHTML。
- **预览懒建**：图片会联网，所以切过去才建，带 `no-referrer` 和 `loading=lazy`。
- **面板高度 250px**：Chrome 弹窗最高 600px，小窗口更矮，再高会截掉底部按钮。

## 命令行

```
webxtract-chrome ⇄ ~/.webxtract-chrome/run/<进程号>.sock ⇄ host.mjs ⇄ Native Messaging ⇄ background.js
```

- **只有三个接口**：打开并提取、提取当前页、状态。不加执行脚本、读 cookie、点击页面之类的能力。
- **开关就是权限**：不另存状态，权限在就是开。只点图标的人，权限和以前一样。
- **不固定扩展 ID**：未打包扩展的 ID 由目录算出，`install` 用同一算法得到它，写进 `allowed_origins`。这样不用在清单里放 `key`，已装的插件点刷新就能升级。项目换位置后要重新 `install`。
- **host 不看内容**：它随 Chrome 启停，只转发。命令断开就通知插件取消，所以 Ctrl+C、强杀都能关掉标签页。
- **连接就是保活**：Native Messaging 端口开着，service worker 不会休眠。断开后由闹钟半分钟内唤醒重连，命令行会等。
- **消息分块**：插件发往 host 单条上限 64 MiB，反向 1 MB。正文按 20 万字符切开发送；请求里只有网址。
- **稳定由后台判断**：后台标签页的计时器会被节流，所以由 service worker 定时去看，不在网页里计时。
- **node 写绝对路径**：Chrome 启动 host 时 PATH 里没有 node。
- **诊断只读**：没授权的插件没法说话，`status` 靠读 Chrome 的进程锁和配置里本插件那一条来判断，不写 Chrome 的任何配置。
- **终端输出过滤控制字符**：网页内容不可信。JSON 里换成转义写法。

## 每条规则的依据

停用后真实页面会变差的，写页面；真实页面没碰到、靠本地样本守着的，标「样本」。

| 规则 | 依据 |
| --- | --- |
| 隐藏短文字 | Facebook 工程博客、arXiv、中文维基 |
| 相关文章 | runoob |
| 「编辑」链接 | 英文维基 |
| 首尾零碎 | GitHub、MDN、Paul Graham、公众号等 11 页 |
| 开头的链接列表 | 博客园合集、CSS-Tricks 目录、GitHub |
| 界面文字、代码块标签 | Facebook 工程博客；draveness.me |
| 重复标题 | arXiv、NVIDIA、Python 文档 |
| 正文中间的目录、面包屑 | 样本 |
| 封面图、导语 | Cloudflare、美团、dev.to、少数派；MDN、CSS-Tricks |
| 没有模型正文时取成段文字最多的容器 | 人民网 |
| 按钮里的图片、图片自己是按钮 | Stripe；Cloudflare |
| 折叠面板的标题和答案 | 样本 |
| 标题锚点、h1 降级 | Python 文档、Cloudflare；公众号、draveness.me |
| 外链列表、链接里的图标 | 英文维基、runoob、少数派；GitHub Trending |
| 纵向合并单元格、加粗旁的空格 | arXiv；公众号 |
| 上游不认的懒加载属性、待办框 | 样本 |

## 变更

- 0.5.0 加命令行 `webxtract-chrome`：用自己的 Chrome 打开网址，把正文送回终端。
- 0.4.0 升级到 webxtract 0.0.6；Markdown 转换交给上游，删掉自己的语法树和转换器；正文区规则按真实页面重新筛过一遍。
- 0.3.0 清理正文内的按钮、分享、面包屑、目录、推荐等杂项；返回格式可选 Markdown / JSON 并记住；Markdown 去掉作者、日期、链接行。
- 0.2.0 输出改为 Markdown；弹窗加「原文 / 预览」标签；按正文边界去掉首尾杂项。
- 0.1.0 首版。
