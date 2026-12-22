# webxtract-chrome

点图标 → 读当前页 DOM → 本地跑 webxtract → 正文进剪贴板。Manifest V3，无后台、无网络、无存储。

```
src/
  manifest.json   权限只有 activeTab / scripting / clipboardWrite
  popup.html/css  弹窗界面，深浅色跟随系统
  popup.js        入口：提取 → 显示 → 复制；只管界面
  page.js         当前标签页 → 文章对象；唯一接触 chrome.* 和 webxtract 的地方
  markdown.js     文章对象 → .md 内容与文件名；纯函数
  icons/          icon.svg 是源文件，PNG 由它导出
scripts/
  build.mjs              src → dist
  webxtract-browser.mjs  esbuild 插件，给 webxtract 垫 node:fs / node:zlib / Buffer
test/
  parity.test.mjs        打包版与 Node 原版逐字段对照
```

依赖方向：`popup → page → webxtract`，`popup → markdown`。

## 决策

- **为什么要打包**：npm 上的 webxtract 0.0.3 只有 Node 入口，加载时同步读权重、解压实体表。构建时把两份数据内嵌，上游源码不改。
- **版本锁死 0.0.3**：垫片依赖上游内部结构。升级后先跑 `npm test`，结构变了构建会直接报错。
- **整页文字兜底**：webxtract 判定「不是文章」时正文恒为 null，所以退回 `innerText`，并在界面说明。
- **弹窗里直接提取**：模型只要几毫秒，不需要 service worker。
- **正文高度 290px**：Chrome 弹窗最高 600px，小窗口更矮，再高会截掉底部按钮。

## 变更

- 0.1.0 首版。
