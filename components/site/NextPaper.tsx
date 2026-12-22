import { COPY, dateText, type Lang } from '@/lib/copy'
import { sunriseMinutes } from '@/lib/sun'
import Sky, { skyOn } from './Sky'

/**
 * The front page of the issue that isn't written yet. The date, the moon and the
 * sunrise of that morning can be worked out, so they are printed. The rest of
 * the page is left empty. `place` is the outline where it will land, for somebody
 * who has not pressed the button yet.
 */
export default function NextPaper({ lang, date, place }: { lang: Lang; date: string; place?: string }) {
  const t = COPY[lang].first, up = sunriseMinutes(date), sunrise = `${Math.floor(up / 60)}:${String(up % 60).padStart(2, '0')}`
  const day = <time dateTime={date}>{dateText(date, lang)}</time>
  if (place) return <div className="paper paper--place"><p className="paper-date">{day}</p><p className="paper-h">{place}</p></div>
  return (
    <div className="paper">
      <p className="paper-flag" aria-hidden="true">Daily<span className="dot" />Brief</p>
      <p className="paper-date">{day}</p>
      <p className="paper-h">{t.headline}</p>
      <Sky sky={skyOn(date)} date={date} className="paper-sky" />
      <p className="paper-say">{t.sky(sunrise).map(line => <span key={line}>{line} </span>)}</p>
      <span className="paper-cols" aria-hidden="true" />
    </div>
  )
}
