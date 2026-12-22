import { COPY, dateText, type Lang } from '@/lib/copy'
import Tilt from '../kit/Tilt'
import type { Entry } from './Archive'
import Sky, { Big } from './Sky'
import { unbroken } from '@/lib/find'

/** One issue as a small front page, under the sky of the morning it went out. */
export default function Sheet({ entry: e, lang, lead }: { entry: Entry; lang: Lang; lead?: boolean }) {
  return (
    <Tilt max={lead ? 3 : 6}>
      <a className="sheet-card" href={e.href} lang={e.lang}>
        <Sky sky={e.sky} date={e.date} cover={e.cover} className="sheet-sky">{e.figure && <Big figure={e.figure} label={e.label} className="sheet-n" />}</Sky>
        <span className="sheet-ground">
          <span className="sheet-when"><time dateTime={e.date}>{dateText(e.date, lang, { month: 'short', day: 'numeric' })}</time>{e.kind === 'long' && <span>{COPY[lang].issue.long}</span>}</span>
          <strong>{unbroken(e.title)}</strong>
          {lead && <span className="sheet-text">{e.text}</span>}
        </span>
      </a>
    </Tilt>
  )
}
