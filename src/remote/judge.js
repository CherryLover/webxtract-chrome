/* ============================================================
 * 打开的是不是用户要的那个网页。不是就报错，不当正文返回
 * ============================================================ */
export class Failure extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

const TYPES = /^(text\/(html|plain)|application\/xhtml\+xml)$/
const SHORT = 1200 // 验证页、登录页的字都很少，长文章里提到这些词不算
const CHALLENGE = /just a moment|verify (that )?you are (a )?human|are you a robot|unusual traffic|security check|人机验证|安全验证|环境异常|完成验证|滑动.{0,6}验证|访问(过于)?频繁/i
const LOGIN_PATH = /(^|[/._-])(log-?in|sign-?in|passport|sso|oauth2?|auth|account\/begin)([/._-]|$)/i

const placeOf = url => { const { host, pathname } = new URL(url); return host.replace(/^www\./, '') + pathname.replace(/\/$/, '') }

// requested 为空表示抓当前页：用户自己看得见，HTTP 状态只当提示
export function judgeLoad({ type, status, title, text, size, hasChallenge }, requested) {
  if (!TYPES.test(type)) throw new Failure('not-html', `这不是网页，类型是 ${type}`)
  if (size < SHORT && (hasChallenge || CHALLENGE.test(`${title}\n${text}`))) throw new Failure('challenge', '网站要求人机验证，请在浏览器里打开并通过后再试')
  if (requested && status >= 400) throw new Failure('http-error', `网站返回 HTTP ${status}`)
}

export function judgeArticle({ url, hasPassword, size }, { isArticle }, requested) {
  if (isArticle && size >= SHORT) return
  const { host, pathname } = new URL(url)
  const isMoved = !requested || placeOf(requested) !== placeOf(url)
  const isLogin = hasPassword || isMoved && LOGIN_PATH.test(`${host}${pathname}`)
  if (isLogin && size < SHORT) throw new Failure('login-required', '打开的是登录页，请先在浏览器里登录')
}
