import { COPY, dateText, type Lang } from '@/lib/copy'
import { unbroken } from '@/lib/find'
import { topicName } from '@/lib/topics'
import type { Entry } from './Archive'
import Photo from './Photo'

/** One issue to open: its photograph, its subject, its headline and its day. */
export default function Sheet({ entry: e, lang }: { entry: Entry; lang: Lang }) {
  return (
    <a className="sheet-card" href={e.href} lang={e.lang}>
      <Photo photo={e.pictured.photo} lang={lang} sizes="(max-width: 900px) 100vw, 560px" />
      <span className="topic">{topicName(e.pictured.topic, e.lang ?? lang)}</span>
      <strong>{unbroken(e.title)}</strong>
      <span className="sheet-text">{e.text}</span>
      <time dateTime={e.date}>{e.kind === 'long' && `${COPY[lang].issue.long}${COPY[lang].issue.comma}`}{dateText(e.date, lang, { month: 'short', day: 'numeric' })}</time>
    </a>
  )
}
