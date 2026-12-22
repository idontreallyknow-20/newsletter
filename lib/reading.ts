import { markdownToHtml } from '@/lib/markdown'
import { plain } from '@/lib/frontpage'

export interface Block { html: string; heading: string | null }

/** An issue as blocks, so the page can point at each heading. */
export function blocks(markdown: string): Block[] {
  return markdown.replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => ({
    // An issue has one h1, the page's own.
    html: markdownToHtml(b.replace(/^#\s/, '## ')),
    heading: plain(/^#{1,6}\s+(.+)/.exec(b)?.[1] ?? '') || null,
  }))
}

/** Minutes to read. Chinese is counted in characters. */
export function minutes(text: string): number {
  const han = (text.match(/[\u4e00-\u9fff]/g) ?? []).length
  const words = text.replace(/[\u4e00-\u9fff]/g, ' ').split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 230 + han / 400))
}
