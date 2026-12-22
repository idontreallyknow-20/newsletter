// Where the moments go. Two of them stand between the parts of an issue, away
// from each other and never beside a list, a table or the chart; the third is
// at the end of the page. An issue too short for two gets one, or none.
import { mainFigure, plain, sentences } from '@/lib/frontpage'
import type { Spot } from './spots'

export interface Piece { kind: 'head' | 'text' | 'other'; size: number }

/** What a block of an issue is, and how long. A Chinese character takes the room of two and a half letters. */
export function pieceOf(html: string, heading: boolean): Piece {
  const text = html.replace(/<[^>]+>/g, ''), han = (text.match(/[\u3400-\u9fff\uff00-\uffef]/g) ?? []).length
  return { kind: heading ? 'head' : /^\s*<p[ >]/.test(html) && !/<(?:ul|ol|table|pre|img|blockquote|h\d)[ >]/.test(html) ? 'text' : 'other', size: text.length + Math.round(han * 1.5) }
}

/** The drawings need words beside them: this many letters before anything but words comes. */
const BESIDE = 760, APART = 1100, WANT = [0.2, 0.62]

/** For each moment that has a place, the block it stands before. */
export function places(pieces: Piece[], spots: readonly Pick<Spot, 'form'>[]): Map<number, number> {
  const out = new Map<number, number>(), from: number[] = [], total = pieces.reduce((n, p) => { from.push(n); return n + p.size }, 0)
  const room = (i: number) => { let n = 0; for (let k = i; k < pieces.length && pieces[k].kind !== 'other'; k++) n += pieces[k].size; return n }
  const words = (i: number) => pieces.slice(1, i).some(p => p.kind === 'text')
  spots.forEach((s, n) => {
    if (s.form === 'end' || n >= WANT.length) return
    const fits = pieces.flatMap((p, i) => (i && [...out.keys()].every(k => from[i] - from[k] > APART) && (s.form === 'band' ? p.kind === 'head' && words(i) : p.kind === 'text' && p.size > 200 && room(i) > BESIDE) ? [i] : []))
    // At the start of a part when there is a choice.
    const off = (i: number) => Math.abs(from[i] / total - WANT[n]) + (s.form !== 'band' && pieces[i - 1].kind !== 'head' ? 0.06 : 0)
    if (fits.length) out.set(fits.reduce((a, b) => (off(b) < off(a) ? b : a)), n)
  })
  return out
}

const worth = (f: string) => (/billion|million|trillion|[万亿]/.test(f) ? 3 : /\d,\d{3}|\d{3}/.test(f) ? 2 : /\d\.\d|\d{2}/.test(f) ? 1 : 0)

/**
 * One figure to set large in the margin, beside the block that says it, where
 * no drawing stands. It is printed as the block prints it: the only figure in
 * its sentence, and not the one over the headline.
 */
export function pulled(pieces: (Piece & { say?: string })[], taken: number[], over?: string): { at: number; figure: string } | null {
  const from: number[] = []; pieces.reduce((n, p) => { from.push(n); return n + p.size }, 0)
  let best: { at: number; figure: string } | null = null, top = 0
  pieces.forEach((p, i) => {
    if (!i || p.kind !== 'text' || !p.say || taken.some(k => from[i] - from[k] > -500 && from[i] - from[k] < APART)) return
    for (const s of sentences(plain(p.say))) {
      const f = mainFigure(s), at = f ? s.indexOf(f) : -1
      if (!f || at < 0 || f === over || s.slice(at).replace(f, '').match(/\d/) || /\d/.test(s.slice(0, at)) || /^[\d.,]/.test(s.slice(at + f.length).replace(/^[.,](?!\d)/, ''))) continue
      const n = worth(f) - (pieces[i - 1].kind === 'head' ? 0 : 0.5)
      if (n > top && n >= 1) { top = n; best = { at: i, figure: f } }
    }
  })
  return best
}
