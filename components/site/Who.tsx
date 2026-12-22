import { COPY, type Lang } from '@/lib/copy'
import { HUB_URL } from '@/lib/seo'

export default function Who({ lang }: { lang: Lang }) {
  const t = COPY[lang].who
  return (
    <section className="who" aria-labelledby="who-h">
      <div className="who-pic">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/joseph.jpg" alt={t.portrait} width={841} height={1036} loading="lazy" decoding="async" />
      </div>
      <div className="who-text">
        <h2 id="who-h">{t.title}</h2>
        {t.body.map(p => <p key={p}>{p}</p>)}
        <p className="who-links"><a className="btn btn--line" href="/about" hrefLang="en">{t.link}</a><a className="btn btn--line" href={HUB_URL} rel="me">{t.site}</a></p>
      </div>
    </section>
  )
}
