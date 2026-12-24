/* ============================================================
 * 杂项的判据。只看通用信号：标签语义、可见性、链接占比、
 * 位置、短文本。每条返回理由；拿不准一律返回 null，即保留。
 * ============================================================ */
import { headingText, isSameTitle } from './facts.js'
import { linkShareOf, pointsHere, squash, weigh } from './text.js'

export const HEADINGS = 'h1,h2,h3,h4,h5,h6'
export const MEDIA = 'img,picture,video,iframe,math,pre,code'

const MOSTLY = 0.75 // 链接占到这个比例，才算「一堆链接」
const MANY = 3

/* ---------- 界面用语：整块文字去掉这些词后什么也不剩，才算 ---------- */
const UI_WORDS = /复制(链接|代码|全文|页面)?|已?(分享|收藏|订阅|关注|点赞|复制)(到|至)?|取消|评论|举报|打印|播报|[大中小]?字号|扫一扫|微信|微博|朋友圈|QQ空间|QQ|浏览|阅读|分钟|次|\b(copy|copied|link|url|as|markdown|page|share|this|post|article|on|to|via|with|save|saved|print|email|subscribe|follow|us|likes?|comments?|tweet|facebook|twitter|x|linkedin|reddit|whatsapp|telegram|pinterest|threads|bluesky|mastodon|hacker|news|click|opens|in|new|window|more|listen|report|min|mins|minutes?|read|views?)\b/gi
const isInterface = text => /\p{L}/u.test(text) && weigh(text) <= 160 && !/\p{L}/u.test(text.replace(UI_WORDS, ''))

const RELATED = /^(相关(文章|阅读|推荐|内容|新闻)|推荐(阅读|文章)|猜你喜欢|.{0,8}(热门|最热|最新)(文章|推荐|新闻|阅读)|更多(文章|内容|推荐)|往期(回顾|推荐|精选|文章)|related(articles?|posts?|stories|reading|content)?|youmayalso(like|enjoy)|youmightalso(like|enjoy)|recommended(foryou|reading|articles|posts)?|more(from|in).{1,30}|more(articles|posts|stories)|readnext|keepreading|popularposts)[:：]?$/i

const linksOf = element => [...element.querySelectorAll('a[href]')].filter(link => link.textContent.trim())

/* ---------- 紧挨代码块的「Go」「复制」 ---------- */
function isCodeLabel(element) {
  const code = [element.previousElementSibling, element.nextElementSibling]
    .map(el => el?.matches('pre') ? el : el?.querySelector(':scope > pre, :scope > * > pre')).find(Boolean)
  if (!code) return false
  const text = squash(element.textContent).toLowerCase()
  return code.parentElement.outerHTML.slice(0, 600).toLowerCase().includes(`language-${text}"`) || isInterface(element.textContent)
}

export function createJudge({ title, base, placeOf }) {
  const isRepeated = element => isSameTitle(headingText(element), title)

  function judgeLinks(element, place) {
    const links = linksOf(element)
    if (links.length < MANY || linkShareOf(element) < MOSTLY) return null
    if (links.every(link => pointsHere(link, base))) return '目录'
    return place === 'lead' ? '开头的链接列表' : null
  }

  // 「首页 > 技术 > 数据库」：去掉链接后只剩分隔符
  function isBreadcrumb(element) {
    const rest = linksOf(element).reduce((left, link) => left.replace(link.textContent, ''), element.textContent)
    return linksOf(element).length > 0 && /[>›»/]/.test(rest) && !/[\p{L}\p{N}]/u.test(rest)
  }

  return element => {
    const place = placeOf(element)
    if (element.matches('pre') || !squash(element.textContent)) return null
    if (place === 'lead' && isRepeated(element)) return '重复标题'
    if (element.matches(HEADINGS) || element.querySelector(MEDIA)) return element.matches(HEADINGS) ? null : judgeLinks(element, place)
    if (isCodeLabel(element)) return '代码块标签'
    if (place !== 'middle' && isInterface(element.textContent)) return '界面文字'
    return place === 'lead' && isBreadcrumb(element) ? '面包屑' : judgeLinks(element, place)
  }
}

// 「[编辑]」这类小节编辑链接：带方括号，或者紧跟在标题后面。返回要删的那一小块
const EDIT = /^[\[【]?(edit(source)?|编辑|編輯|编辑源代码|編輯原始碼)[\]】]?$/i
const bare = element => element.textContent.replace(/\s+/g, '')
export function editLinkOf(link) {
  if (!EDIT.test(bare(link))) return null
  let block = link
  while (EDIT.test(bare(block.parentElement))) block = block.parentElement
  return /[\[【]/.test(bare(block)) || block.previousElementSibling?.matches(HEADINGS) ? block : null
}

export const isRelatedTitle = element => RELATED.test(squash(element.textContent))
