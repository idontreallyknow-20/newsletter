import { COPY, at, home, type Lang } from '@/lib/copy'
import Footer from './Footer'
import Header from './Header'

export default function Lost({ lang }: { lang: Lang }) {
  const t = COPY[lang].lost
  return (
    <>
      <Header lang={lang} twin={home(lang === 'zh' ? 'en' : 'zh')} />
      <main id="main" className="lost">
        <h1 className="page-h">{t.title}</h1>
        <p>{t.body}</p>
        <p className="row"><a className="btn btn--sun" href={home(lang)}>{t.home}</a><a className="btn btn--line" href={at(lang, '/issues')}>{t.archive}</a></p>
        <picture>
          <source media="(prefers-reduced-motion: no-preference)" srcSet="/sky/doorstep.svg#live" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="lost-pic" src="/sky/doorstep.svg" alt="" width={1440} height={1000} decoding="async" />
        </picture>
      </main>
      <Footer lang={lang} />
    </>
  )
}
