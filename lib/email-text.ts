// The plain-text half of every email. Some readers prefer it, screen readers
// and watches use it, and spam filters distrust mail that has none.
import { Marked, type Token, type Tokens } from 'marked'
import { chineseBold, safeUrl } from '@/lib/markdown'

const lexer = new Marked({ extensions: [chineseBold] }, { gfm: true, breaks: true })
const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

function inline(tokens: Token[] | undefined, baseUrl?: string): string {
  return (tokens ?? []).map(t => {
    switch (t.type) {
      case 'br': return '\n'
      case 'html': return ''
      case 'image': return (t as Tokens.Image).text
      case 'link': {
        const label = inline((t as Tokens.Link).tokens, baseUrl), url = safeUrl((t as Tokens.Link).href, 'link', baseUrl)
        return !url || url === label || url === `mailto:${label}` ? label : `${label} (${url})`
      }
      default: return 'tokens' in t && t.tokens ? inline(t.tokens, baseUrl) : decode((t as Tokens.Text).text ?? '')
    }
  }).join('')
}

function block(t: Token, baseUrl?: string): string {
  switch (t.type) {
    case 'space': case 'html': case 'def': return ''
    case 'hr': return '* * *'
    case 'heading': { const h = inline(t.tokens, baseUrl); return `${h}\n${'-'.repeat(Math.min(width(h), 60))}` }
    case 'code': return (t as Tokens.Code).text
    case 'blockquote': return blocks((t as Tokens.Blockquote).tokens, baseUrl).split('\n').map(l => `> ${l}`.trimEnd()).join('\n')
    case 'list': {
      const list = t as Tokens.List
      return list.items.map((item, i) => {
        const mark = list.ordered ? `${Number(list.start || 1) + i}. ` : '- '
        return mark + blocks(item.tokens, baseUrl).replace(/\n{2,}/g, '\n').replace(/\n/g, `\n${' '.repeat(mark.length)}`)
      }).join('\n')
    }
    case 'table': {
      const table = t as Tokens.Table
      return [table.header, ...table.rows].map(row => row.map(c => inline(c.tokens, baseUrl)).join(' | ')).join('\n')
    }
    default: return 'tokens' in t && t.tokens ? inline(t.tokens, baseUrl) : decode((t as Tokens.Text).text ?? '')
  }
}
const width = (s: string) => Array.from(s).reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0)
const blocks = (tokens: Token[], baseUrl?: string) => tokens.map(t => block(t, baseUrl)).filter(Boolean).join('\n\n')

export function markdownToText(markdown: string, baseUrl?: string): string {
  return blocks(lexer.lexer(markdown || ''), baseUrl).trim()
}
