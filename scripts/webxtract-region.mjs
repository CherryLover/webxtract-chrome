/* ============================================================
 * 构建时改 webxtract 的两处内部行为
 *
 * 上游的 Markdown / HTML 只保留模型选中的段落，会丢列表项、小标题
 * 和图片；判定不是文章时又不给正文。两件事都没有公开选项，所以：
 *   selectRegion  转换传入的整个 <body>，正文范围由 src/region 决定
 *   bodyText      不是文章也给出模型选中的段落
 * 版本锁死；内部代码一变，这里找不到原文，构建直接报错。
 * ============================================================ */
import { readFileSync } from 'node:fs'

const PATCHES = {
  selectRegion: ['function Xl(t,e,s,n){', '$&return{main:t.root.find("body")||t.root,bounds:new Set};'],
  bodyText: ['o=c||n.rich,', 'o=!0,'],
}

function patch(source) {
  return Object.entries(PATCHES).reduce((code, [name, [from, to]]) => {
    if (code.split(from).length !== 2) throw new Error(`webxtract 的内部结构变了，找不到 ${name}`)
    return code.replace(from, to)
  }, source)
}

export const webxtractRegion = {
  name: 'webxtract-region',
  setup: build => build.onLoad({ filter: /webxtract[\\/]dist[\\/]browser\.js$/ }, ({ path }) => ({ contents: patch(readFileSync(path, 'utf8')) })),
}
