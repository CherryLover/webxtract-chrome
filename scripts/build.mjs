/* ============================================================
 * 构建：src/ → dist/（Chrome 里「加载已解压的扩展程序」选 dist）
 * ============================================================ */
import { cpSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { webxtractRegion } from './webxtract-region.mjs'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
rmSync('dist', { recursive: true, force: true })

await build({
  entryPoints: ['src/popup/popup.js', 'src/remote/background.js', 'src/remote/offscreen.js'],
  outdir: 'dist',
  entryNames: '[name]',
  chunkNames: 'shared-[hash]',
  splitting: true, // 弹窗和离屏页面共用同一份提取代码
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'chrome120',
  plugins: [webxtractRegion],
})

for (const [from, to] of [['manifest.json'], ['popup/popup.html', 'popup.html'], ['popup/popup.css', 'popup.css'], ['remote/offscreen.html', 'offscreen.html'], ['icons']]) {
  cpSync(`src/${from}`, `dist/${to ?? from}`, { recursive: true, filter: path => !path.endsWith('.svg') })
}
cpSync('LICENSE', 'dist/LICENSE')
cpSync('node_modules/webxtract/THIRD_PARTY_LICENSES.txt', 'dist/THIRD_PARTY_LICENSES.txt')
console.log('构建完成：dist/')
