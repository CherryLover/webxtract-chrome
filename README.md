# webxtract-chrome

点一下 Chrome 工具栏图标，当前网页的正文就进剪贴板，弹窗里同时显示标题、作者、日期和全文。

提取由 [webxtract](https://github.com/taehnkim/webxtract)（作者 [Tae Kim](https://taekim.dev)，MIT 许可）完成。它是一个很小的机器学习模型，直接在浏览器里跑，插件不发任何网络请求。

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

- 点图标：提取并自动复制正文。
- 「复制正文」：再复制一次。
- 「下载 .md」：保存为 Markdown 文件，带标题、作者、日期和原文链接。正文是纯文本，不保留链接、图片和加粗。

页面不像文章时（比如首页、列表页），会改为复制整页可见文字，并在弹窗里说明。

## 已知限制

- webxtract 还是 alpha 版，训练数据以英文工程文章为主。实测的几篇中文文章正文基本完整，但开头或结尾常混入面包屑、相关文章之类的内容。
- 维基百科效果不好：中英文页面开头都会混入整串语言列表。
- `chrome://` 页面、Chrome 应用商店等，浏览器不允许任何扩展读取。
- 不读取 iframe 和 Shadow DOM 里的内容；还没滚动加载出来的部分也拿不到。

## 权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 只在你点图标时读取当前这一个标签页 |
| `scripting` | 取出页面的 HTML |
| `clipboardWrite` | 自动复制正文 |

## 开发

`npm test` 检查打包后的模型与 Node 原版结果是否逐字段一致。

## 许可

MIT。webxtract 及其依赖的许可声明随构建产物一起放在 `dist` 里。
