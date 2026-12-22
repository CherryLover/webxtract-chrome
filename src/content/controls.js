/* ============================================================
 * 按钮：绝大多数是界面，但有两种装着正文
 *   折叠面板 / 问答的标题  → 换成普通文字，对应的答案一并保护
 *   点击放大的图片         → 只留图片
 * ============================================================ */
import { isProse, linkShareOf, squash, weigh } from './text.js'

const CONTROLS = 'button,[role=button],[role=switch],input,select,textarea'
const MENUS = 'nav,[role=navigation],[role=menu],[role=menubar],[role=toolbar],[role=tablist],body > header'
const TOGGLE_WORDS = /^(展开|收起|折叠|显示|隐藏|更多|查看|阅读|全文|全部|菜单|目录|打开|关闭|show|hide|expand|collapse|read|view|see|more|less|all|menu|toggle|open|close|navigation|tableofcontents|contents|the|full|article)+$/i
const MIN_TITLE = 6

// 图标里的说明文字（svg title）不算按钮上的字
const labelOf = control => {
  const copy = control.cloneNode(true)
  copy.querySelectorAll('svg,style,script').forEach(extra => extra.remove())
  return copy.textContent
}

function isPanelTitle(control) {
  const text = labelOf(control)
  if (weigh(text) < MIN_TITLE || TOGGLE_WORDS.test(squash(text)) || control.closest(MENUS) || control.hasAttribute('aria-haspopup')) return false
  const heading = control.closest('h1,h2,h3,h4,h5,h6,dt,summary')
  const isWholeHeading = heading && weigh(text) * 2 >= weigh(heading.textContent)
  return control.hasAttribute('aria-expanded') || control.hasAttribute('aria-controls') || isWholeHeading
}

const panelOf = (doc, control) =>
  doc.getElementById(control.getAttribute('aria-controls')) ??
  (control.closest('h1,h2,h3,h4,h5,h6,dt') ?? control).nextElementSibling

function unwrap(doc, control) {
  if (control.closest('h1,h2,h3,h4,h5,h6,dt,summary,p')) {
    const span = doc.createElement('span')
    span.append(...control.childNodes)
    return span
  }
  const paragraph = doc.createElement('p')
  paragraph.append(doc.createElement('strong'))
  paragraph.firstChild.append(...control.childNodes)
  return paragraph
}

const picturesIn = control => [...control.querySelectorAll('picture,noscript,img')].filter(el => !el.parentElement.closest('picture,noscript'))

// 返回必须保护的元素：面板标题和面板内容
export function tidyControls(doc) {
  const keep = new Set()
  for (const control of [...doc.body.querySelectorAll(CONTROLS)]) {
    if (!control.isConnected || control.matches('img,picture') || control.matches('li > input[type=checkbox], li > label > input[type=checkbox]')) continue
    const panel = panelOf(doc, control)
    const isForm = panel?.matches('form') || panel?.querySelector('input:not([type=checkbox]),textarea')
    const isMenu = panel && linkShareOf(panel) >= 0.5
    if (!isForm && !isMenu && isPanelTitle(control)) {
      const title = unwrap(doc, control)
      control.replaceWith(title)
      keep.add(title)
      if (panel) keep.add(panel)
    } else if (isProse(control.textContent)) control.replaceWith(...control.childNodes)
    else control.replaceWith(...picturesIn(control))
  }
  return keep
}
