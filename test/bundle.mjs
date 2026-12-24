/* ============================================================
 * 测试与弹窗用同一份打包结果：webxtract 的浏览器入口加构建补丁
 * ============================================================ */
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { webxtractRegion } from '../scripts/webxtract-region.mjs'

const { window } = new JSDOM('')
Object.assign(globalThis, { DOMParser: window.DOMParser, document: window.document })

const { outputFiles: [{ text }] } = await build({
  stdin: { contents: `export * from './src/article.js'; export * from './src/popup/preview.js'; export { extract } from 'webxtract'`, resolveDir: `${import.meta.dirname}/..` },
  bundle: true, write: false, format: 'esm', target: 'chrome120', plugins: [webxtractRegion],
})
export const { buildArticle, toFilename, renderPreview, extract } = await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`)
