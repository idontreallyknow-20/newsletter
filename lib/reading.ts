import { markdownToHtml } from '@/lib/markdown'
import { sentences, mainFigure, plain, wordsIn, type WordCut } from '@/lib/frontpage'

export interface Block { html: string; heading: boolean; notes: Pick<WordCut, 'term' | 'meaning'>[]; figure: string | null }

/** An issue as blocks, so a term can be explained in the margin of the paragraph that uses it. */
export function blocks(markdown: string): Block[] {
  let pulled = false
  return markdown.replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    const heading = /^#{1,6}\s/.test(b)
    let figure: string | null = null
    if (!heading && !pulled) {
      const s = sentences(plain(b)).find(x => mainFigure(x))
      if (s) { figure = mainFigure(s); pulled = true }
    }
    // An issue has one h1, the page's own.
    const html = markdownToHtml(b.replace(/^#\s/, '## '))
    return { html, heading, notes: wordsIn({ body: b, slug: '', date: '' }), figure }
  })
}

/** Minutes to read. Chinese is counted in characters. */
export function minutes(text: string): number {
  const han = (text.match(/[\u4e00-\u9fff]/g) ?? []).length
  const words = text.replace(/[\u4e00-\u9fff]/g, ' ').split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 230 + han / 400))
}
