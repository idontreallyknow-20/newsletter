import type { Lang } from '@/lib/copy'

const words = new Intl.Segmenter('zh', { granularity: 'word' })

/** A Chinese title that breaks between words, never inside one. For server components only: browsers cut words differently. */
export default function Phrases({ text, lang }: { text: string; lang: Lang }) {
  if (lang !== 'zh') return text
  return [...words.segment(text)].map(({ segment: s, index }) => ([...s].length > 1 && [...s].length < 7 ? <span key={index} className="word">{s}</span> : s))
}
