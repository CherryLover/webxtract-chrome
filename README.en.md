[中文](README.md) | English

# webxtract-chrome

Click the Chrome toolbar icon and the main content of the current page goes to your clipboard. Images, tables, headings, links, lists and code blocks are kept; clutter such as buttons, share links, breadcrumbs, tables of contents and related articles is removed. You can choose Markdown or JSON output.

Content detection and Markdown conversion are done by [webxtract](https://github.com/taehnkim/webxtract) (by [Tae Kim](https://taekim.dev), MIT licensed), a very small machine learning model that runs entirely in the browser. Page content is never sent to a server.

The extension's interface is in Chinese. This document gives each label with its English meaning.

## Installation

Requires Node.js 20 or later and Chrome 120 or later.

```sh
git clone https://github.com/CherryLover/webxtract-chrome.git
cd webxtract-chrome
npm ci
npm run build
```

1. Open `chrome://extensions` and turn on "Developer mode" in the top right corner.
2. Click "Load unpacked" and select the project's `dist` folder.
3. Pin 「webxtract 正文提取」 from the puzzle-piece menu in the toolbar.

To update, run `git pull && npm ci && npm run build`, then click the extension's reload button in `chrome://extensions`.

## Usage

- Click the icon: extracts the content and copies it in the selected format.
- "Markdown / JSON": switches the output format and copies the new format right away. Your choice is remembered for the next click.
- 「原文」 (Source): shows exactly what is copied and downloaded.
- 「预览」 (Preview): shows the rendered result, which is the same for both formats. Formulas are shown as TeX source.
- 「复制」 (Copy) and 「下载」 (Download): follow the selected format. Downloads are saved as `.md` or `.json`.

Markdown output contains only a top-level title and the body. Authors and date are shown at the top of the popup and are available as JSON fields.

If a page doesn't look like an article and has no body paragraphs (a home page or a list page, for example), the extension converts the whole page instead and says so in the popup.

### When it uses the network

Extracting and copying make no network requests. Only when you switch to 「预览」 (Preview) does the browser load images from the sites that host them, each one as you scroll to it, without sending a referrer. Some sites block external use of their images; those show 「图片加载失败」 (Image failed to load), but the URLs in the Markdown are still correct.

### Conversion rules

- Images: the real URL of a lazy-loaded image is preferred, and relative URLs are made absolute. Images embedded directly in the page (`data:`) have no URL to write and are left out.
- Tables: vertically merged cells repeat their content on every row, while horizontally merged cells are written once.
- Footnotes become `[^1]`. Formulas become `$…$` or `$$…$$` when the page contains their TeX source.

## JSON structure

```json
{
  "schemaVersion": 1,
  "url": "https://example.org/blog/post",
  "title": "Why we batch our writes",
  "authors": ["Jane Doe"],
  "publishedAt": "2026-05-04",
  "isArticle": true,
  "fallback": null,
  "content": [
    { "type": "heading", "level": 2, "text": "Approach", "markdown": "Approach" },
    { "type": "paragraph", "text": "Read the docs first.", "markdown": "Read [the docs](https://example.org/doc) first." },
    { "type": "image", "url": "https://example.org/a.png", "alt": "Architecture", "caption": "Figure 1", "link": null },
    { "type": "table", "headers": ["Name", "Value"], "rows": [["A", "1"]], "markdown": "| Name | Value |\n| --- | --- |\n| A | 1 |" }
  ],
  "images": [
    { "url": "https://example.org/a.png", "alt": "Architecture", "caption": "Figure 1", "link": null }
  ]
}
```

Top-level fields are always present. Anything that can't be detected is `null` or an empty array.

| Field | Description |
| --- | --- |
| `schemaVersion` | Structure version, incremented on incompatible field changes |
| `isArticle` | Whether webxtract considers the page an article |
| `fallback` | Normally `null`. When a fallback is used, it is `{ reason, message }`, where `reason` is `not-article` (doesn't look like an article; the content may include menus and buttons) or `structure-mismatch` (the body couldn't be matched to the page structure; the content is plain text) |
| `content` | Content blocks in reading order, excluding the article title |
| `images` | All images in the content, including small ones inside paragraphs and tables |

Content blocks:

| `type` | Other fields |
| --- | --- |
| `heading` | `level` (1–6), `text`, `markdown` |
| `paragraph` | `text`, `markdown` |
| `list` | `ordered`, `start` (`null` for unordered lists), `items`: each has `text`, `markdown`, `checked` (`null` if not a task item) and `content` (nested lists and other blocks) |
| `quote` | `content` |
| `code` | `language`, `text` |
| `image` | `url`, `alt`, `caption`, `link` (the address the image links to) |
| `table` | `headers` (empty array if there is no header), `rows` (plain cell text), `markdown` |
| `math` | `text` (TeX source); inline formulas stay in the paragraph text |
| `divider` | None |
| `footnote` | `id`, `content`; references in the body are written as `[^id]` |

`text` is plain text; `markdown` keeps links, bold, italics and inline images.

## Known limitations

- webxtract is still an alpha release, trained mainly on English engineering articles. When the cleanup step is unsure, it keeps the content, so an ad or author bio occasionally gets through. For example, if the model takes an ad for body text, the extension won't remove it.
- Chrome doesn't allow any extension to read `chrome://` pages, the Chrome Web Store and similar pages.
- Content inside iframes and Shadow DOM is not read, nor is anything that hasn't been loaded by scrolling yet.
- Graphics drawn with SVG or Canvas may not be exported.
- Ordinary paragraphs starting with `# `, `- ` or `1. ` are not escaped and turn into headings or lists. A literal `&amp;` in the text becomes `&`.
- Links inside Chinese text get an extra space on each side.
- Authors and dates are detected by webxtract and can be missing or wrong.

## Permissions

| Permission | Purpose |
| --- | --- |
| `activeTab` | Reads only the current tab, and only when you click the icon |
| `scripting` | Gets the page's HTML |
| `clipboardWrite` | Copies the result automatically |

The format choice is kept in the localStorage of the extension's own page, so no storage permission is needed.

## Development

`npm test` checks two things: that webxtract, which is patched at build time, selects the same body text as the original, and that local samples convert to correct Markdown and JSON, with clutter removed, similar-looking body text kept, and malicious pages kept out of the preview. `jsdom` and `marked` are used only for testing and are not included in the build.

## License

MIT. License notices for webxtract and its dependencies are included in `dist` with the build output.
