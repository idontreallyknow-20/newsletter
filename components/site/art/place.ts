// Where the moments go. Two of them stand between the parts of an issue, away
// from each other and never beside a list, a table or the chart; the third is
// at the end of the page. An issue too short for two gets one, or none.
import type { Spot } from './spots'

export interface Piece { kind: 'head' | 'text' | 'other'; size: number }

/** What a block of an issue is, and how long. A Chinese character takes the room of two and a half letters. */
export function pieceOf(html: string, heading: boolean): Piece {
  const text = html.replace(/<[^>]+>/g, ''), han = (text.match(/[\u3400-\u9fff\uff00-\uffef]/g) ?? []).length
  return { kind: heading ? 'head' : /^\s*<p[ >]/.test(html) && !/<(?:ul|ol|table|pre|img|blockquote|h\d)[ >]/.test(html) ? 'text' : 'other', size: text.length + Math.round(han * 1.5) }
}

/** The drawings need words beside them: this many letters before anything but words comes. */
const BESIDE = 760, APART = 1000, WANT = [0.2, 0.62]

/** For each moment that has a place, the block it stands before. */
export function places(pieces: Piece[], spots: readonly Pick<Spot, 'form'>[]): Map<number, number> {
  const from: number[] = [], total = pieces.reduce((n, p) => { from.push(n); return n + p.size }, 0)
  const room = (i: number) => { let n = 0; for (let k = i; k < pieces.length && pieces[k].kind !== 'other'; k++) n += pieces[k].size; return n }
  const fits = (s: Pick<Spot, 'form'>, i: number) => i > 0 && (s.form === 'band' ? pieces[i].kind === 'head' && pieces.slice(1, i).some(p => p.kind === 'text') : pieces[i].kind === 'text' && pieces[i].size > 200 && room(i) > BESIDE)
  // Where each could stand, and how far that is from where it should: at the start of a part when there is a choice.
  const [one, two] = WANT.map((want, n) => {
    const s = spots[n], all: { i: number; n: number; off: number }[] = []
    if (s && s.form !== 'end') pieces.forEach((_, i) => { if (fits(s, i)) all.push({ i, n, off: Math.abs(from[i] / total - want) + (s.form !== 'band' && pieces[i - 1].kind !== 'head' ? 0.06 : 0) }) })
    return all
  })
  const both = one.flatMap(a => two.filter(b => from[b.i] - from[a.i] > APART).map(b => ({ set: [a, b], off: a.off + b.off })))
  const best = <T extends { off: number }>(list: T[]) => list.reduce<T | null>((a, b) => (a && a.off <= b.off ? a : b), null)
  const alone = best(one.length ? one : two)
  return new Map((best(both)?.set ?? (alone ? [alone] : [])).map(x => [x.i, x.n]))
}
