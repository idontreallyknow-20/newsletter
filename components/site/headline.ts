import type { Article } from '@/lib/articles'
import { longCaption } from '@/lib/figures'

/** The one number each piece starts from, taken from its own chart. */
export function headline(a: Article): { value: string; label: string; short: string } {
  const d = a.figure.data.at(-1)!, first = a.figure.data[0]
  const thousands = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(2)} million` : `$${v},000`)
  const show = (v: number) => a.figure.unit === '%' ? `${v}%` : a.figure.unit === 'USD' ? (v < 1 ? `${Math.round(v * 100)}¢` : `$${v}`) : a.figure.unit?.startsWith('CAD') ? thousands(v) : String(v)
  // For a chart that compares, the point is the first bar. For one that runs over time, it is the last.
  const pick = a.figure.kind === 'bars' && a.figure.unit === '%' ? first : d
  return { value: show(pick.value), short: longCaption(a.slug) ?? a.figure.title.split(',')[0], label: `${a.figure.title}${a.figure.kind === 'stat' ? '' : `, ${pick.label}`}` }
}
