import type { Lang } from '@/lib/copy'
import { HELD } from '@/lib/find'

const words = new Intl.Segmenter('zh', { granularity: 'word' })

/** GPT-4 in one piece, and a Chinese title that breaks between words, never inside one. For server components only: browsers cut words differently. */
export default function Phrases({ text, lang }: { text: string; lang: Lang }) {
  const parts = text.split(HELD)
  if (lang !== 'zh' && parts.length < 2) return text
  return parts.map((p, n) => (n % 2 ? <span key={n} className="word">{p}</span> : lang !== 'zh' ? p : [...words.segment(p)].map(({ segment: s, index }) => ([...s].length > 1 && [...s].length < 7 ? <span key={`${n}-${index}`} className="word">{s}</span> : s))))
}
