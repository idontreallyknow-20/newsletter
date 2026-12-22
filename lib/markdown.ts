import { Marked, Renderer } from 'marked'

// Issues are written by a model and committed to a public repo, so the text is
// treated as untrusted: raw HTML is dropped, and a link or image only survives
// with an address that can do no harm. marked itself checks none of this.

/** The address if it is safe to put in a page or an email, otherwise null. */
export function safeUrl(href: string | null | undefined, kind: 'link' | 'image' = 'link', baseUrl?: string): string | null {
  const raw = (href ?? '').replace(/[\u0000-\u0020\u007f\u200b\ufeff]+/g, '')
  if (!raw) return null
  if (kind === 'link' && raw.startsWith('#')) return raw
  if (/^\/(?![/\\])/.test(raw)) return baseUrl ? baseUrl.replace(/\/$/, '') + raw : raw
  try {
    const { protocol } = new URL(raw)
    if (protocol === 'https:') return raw
    if (kind === 'link' && (protocol === 'http:' || protocol === 'mailto:')) return raw
  } catch { /* not an address */ }
  return null
}

const attr = (s: string) => s.replace(/&(?!amp;|lt;|gt;|quot;|#39;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

function make(baseUrl?: string) {
  const renderer = new Renderer()
  renderer.html = () => ''
  renderer.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens)
    const url = safeUrl(href, 'link', baseUrl)
    return url ? `<a href="${attr(url)}"${title ? ` title="${attr(title)}"` : ''}>${text}</a>` : text
  }
  renderer.image = ({ href, text }) => {
    const url = safeUrl(href, 'image', baseUrl)
    return url ? `<img src="${attr(url)}" alt="${attr(text)}">` : attr(text)
  }
  // Its own instance: marked.use() on the shared one stacks up every time a module reloads.
  return new Marked({ renderer, breaks: true, gfm: true, async: false })
}

const site = make()

/** `baseUrl` makes site links absolute, which email needs. */
export function markdownToHtml(markdown: string, baseUrl?: string): string {
  if (!markdown) return ''
  return (baseUrl ? make(baseUrl) : site).parse(markdown) as string
}
