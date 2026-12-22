/* ============================================================
 * 构建：src/ → dist/（Chrome 里「加载已解压的扩展程序」选 dist）
 * ============================================================ */
import { cpSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { webxtractBrowser } from './webxtract-browser.mjs'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
rmSync('dist', { recursive: true, force: true })

await build({
  entryPoints: ['src/popup/popup.js'],
  outfile: 'dist/popup.js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'chrome120',
  // 权重已内嵌，import.meta.url 只会传给替身函数，不会真的去读文件
  plugins: [webxtractBrowser],
})

for (const [from, to] of [['manifest.json'], ['popup/popup.html', 'popup.html'], ['popup/popup.css', 'popup.css'], ['icons']]) {
  cpSync(`src/${from}`, `dist/${to ?? from}`, { recursive: true, filter: path => !path.endsWith('.svg') })
}
cpSync('LICENSE', 'dist/LICENSE')
cpSync('node_modules/webxtract/THIRD_PARTY_LICENSES.txt', 'dist/THIRD_PARTY_LICENSES.txt')
console.log('构建完成：dist/')
