/* ============================================================
 * 文章 → Markdown 文件
 * ============================================================ */
export const describe = ({ authors, publishedAt }) => [authors.join('、'), publishedAt].filter(Boolean).join(' · ')

export const toMarkdown = article =>
  [`# ${article.title}`, describe(article), `原文：${article.url}`, article.body].filter(Boolean).join('\n\n') + '\n'

export const toFilename = title =>
  `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim().slice(0, 80).trim() || '正文'}.md`
