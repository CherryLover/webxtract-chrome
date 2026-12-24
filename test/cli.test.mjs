/* ============================================================
 * 命令行：参数、帮助、输出过滤、host 转发。不需要 Chrome
 * ============================================================ */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { COMMANDS, EXIT, HELP, OPTIONS } from '../cli/help.mjs'
import { compose } from '../cli/text.mjs'
import { extensionId } from '../cli/paths.mjs'
import { judgeArticle, judgeLoad } from '../src/remote/judge.js'

const CLI = join(import.meta.dirname, '../cli')
const home = mkdtempSync('/tmp/wxc-') // socket 路径有长度上限，不能放在很深的目录里
const env = { ...process.env, WEBXTRACT_CHROME_HOME: home }
process.on('exit', () => rmSync(home, { recursive: true, force: true }))
const run = (...args) => spawnSync(process.execPath, [join(CLI, 'main.mjs'), ...args], { env, encoding: 'utf8' })

/* ---------- 参数与帮助 ---------- */
test('帮助：几种写法相同，走标准输出', () => {
  for (const args of [[], ['-h'], ['--help'], ['install', '-h'], ['status', '--help'], ['uninstall', '-h'], ['https://a.com', '-h']]) {
    const { status, stdout, stderr } = run(...args)
    assert.deepEqual([status, stdout, stderr], [0, HELP, ''], args.join(' '))
  }
  assert.equal(run('-v').stdout, run('--version').stdout)
})

test('帮助和两份 README 写全了命令、选项、退出码', () => {
  const texts = ['README.md', 'README.en.md'].map(name => readFileSync(join(CLI, '..', name), 'utf8'))
  for (const text of [HELP, ...texts]) {
    for (const name of Object.keys(OPTIONS)) assert.ok(text.includes(`--${name}`), name)
    for (const name of [...Object.keys(COMMANDS), ...Object.keys(EXIT)]) assert.match(text, new RegExp(`\\b${name}\\b`))
  }
})

test('参数写错：指出错在哪，退出码 2，标准输出为空', () => {
  const cases = [
    [['--nope'], '--nope'], [['https://a.com', '--format', 'xml'], '--format'], [['https://a.com', '--timeout', '0'], '--timeout'], [['--out'], '--out'],
    [['file:///etc/hosts'], 'file:///etc/hosts'], [['chrome://version'], 'chrome://version'], [['https://a.com', '--current'], '--current'], [['--keep'], '没有网址'], [['status', 'x'], 'status'],
  ]
  for (const [args, word] of cases) {
    const { status, stdout, stderr } = run(...args)
    assert.deepEqual([status, stdout], [2, ''], args.join(' '))
    assert.ok(stderr.includes(word) && stderr.includes('--help'), stderr)
  }
})

test('没登记时退出码 3，并说明原因', () => {
  for (const args of [['status'], ['https://a.com']]) {
    const { status, stderr } = run(...args)
    assert.equal(status, 3)
    assert.match(stderr, /install/)
  }
})

/* ---------- 输出 ---------- */
test('控制字符：Markdown 里去掉，JSON 里转义', () => {
  assert.equal(compose(['# 标题\u001b[31m\n\t正文\u009b2J\r\n'], 'markdown', false), '# 标题[31m\n\t正文2J\n')
  const outputs = ['{"a":"\u009b"}\n', '{"b":1}\n']
  const text = compose(outputs, 'json', true)
  assert.ok(!text.includes('\u009b'))
  assert.deepEqual(JSON.parse(text), [{ a: '\u009b' }, { b: 1 }])
})

/* ---------- 打开的是不是用户要的网页 ---------- */
const page = { url: 'https://a.com/post', title: '文章', text: '正文', size: 5000, type: 'text/html', status: 200, hasPassword: false, hasChallenge: false }
const codeOf = (change, { requested = page.url, isArticle = false } = {}) => {
  const load = { ...page, ...change }
  try { judgeLoad(load, requested); judgeArticle(load, { isArticle }, requested) } catch ({ code }) { return code }
  return null
}
test('错误页、登录页、验证页报错，正常页面放行', () => {
  assert.equal(codeOf({}), null)
  assert.equal(codeOf({ status: 404 }), 'http-error')
  assert.equal(codeOf({ status: 404 }, { requested: null }), null)
  assert.equal(codeOf({ type: 'application/pdf' }), 'not-html')
  assert.equal(codeOf({ size: 60, text: '当前环境异常，完成验证后即可继续访问。' }), 'challenge')
  assert.equal(codeOf({ size: 60, status: 403, title: 'Just a moment...' }), 'challenge')
  assert.equal(codeOf({ size: 60, hasPassword: true }), 'login-required')
  assert.equal(codeOf({ size: 60, url: 'https://sso.a.com/login?next=1' }), 'login-required')
  assert.equal(codeOf({ text: '怎样做人机验证', hasPassword: true }, { isArticle: true }), null)
})

/* ---------- host：扮演 Chrome 一侧 ---------- */
const frame = message => {
  const body = Buffer.from(JSON.stringify(message))
  const head = Buffer.alloc(4)
  head.writeUInt32LE(body.length)
  return Buffer.concat([head, body])
}
function startHost() {
  const host = spawn(process.execPath, [join(CLI, 'host.mjs')], { env })
  const seen = []
  host.stdout.on('data', data => {
    for (let at = 0; at < data.length;) {
      const end = at + 4 + data.readUInt32LE(at)
      seen.push(JSON.parse(data.subarray(at + 4, end)))
      at = end
    }
  })
  return { host, seen, reply: message => host.stdin.write(frame(message)) }
}
async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise(resolve => setTimeout(resolve, 30))
  }
  assert.fail('等不到')
}

test('host：转发、拼回分块、命令中断时取消、退出时清掉 socket', async t => {
  const { host, seen, reply } = startHost()
  t.after(() => host.kill())
  const run = join(home, 'run')
  await until(() => existsSync(run) && readdirSync(run).length)
  await until(() => (statSync(join(run, `${host.pid}.sock`)).mode & 0o777) === 0o600)
  assert.equal(statSync(run).mode & 0o777, 0o700)

  const cli = spawn(process.execPath, [join(CLI, 'main.mjs'), 'https://a.com/x'], { env })
  let output = ''
  cli.stdout.setEncoding('utf8')
  cli.stdout.on('data', data => { output += data })
  await until(() => seen.at(-1)?.method === 'status')
  reply({ id: seen.at(-1).id, result: { version: '0', lastUsed: 1 } })
  await until(() => seen.at(-1).method === 'open')
  const { id, params } = seen.at(-1)
  assert.deepEqual(params, { format: 'markdown', timeout: 30, keep: false, url: 'https://a.com/x' })
  const long = '正文'.repeat(400_000)
  reply({ id, chunk: long })
  reply({ id, chunk: '结尾\n' })
  reply({ id, result: { title: '题', isArticle: true, notice: '' } })
  await new Promise(resolve => cli.on('close', resolve))
  assert.ok(output === `${long}结尾\n`)

  const stopped = spawn(process.execPath, [join(CLI, 'main.mjs'), 'https://a.com/y'], { env })
  await until(() => seen.at(-1).method === 'status')
  reply({ id: seen.at(-1).id, result: { version: '0', lastUsed: 1 } })
  await until(() => seen.at(-1).method === 'open')
  const { id: open } = seen.at(-1)
  stopped.kill('SIGINT')
  await until(() => seen.at(-1).method === 'cancel')
  assert.equal(seen.at(-1).id, open)

  host.stdin.end()
  await until(() => !readdirSync(run).length)
})

test('扩展 ID 的算法与 Chrome 一致', () => {
  // 右边是真实 Chrome 加载这个目录时给出的 ID
  assert.equal(extensionId('/private/tmp/wxc-up/repo/dist'), 'kibhbdgjacfbnccfoijoamcehopejcig')
})
