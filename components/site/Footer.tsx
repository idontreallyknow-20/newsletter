import { COPY, at, home, type Lang } from '@/lib/copy'
import { HUB_URL } from '@/lib/seo'

export default function Footer({ lang }: { lang: Lang }) {
  const t = COPY[lang].foot
  return (
    <footer className="foot" lang={lang === 'zh' ? 'zh-CN' : 'en-CA'}>
      <a className="foot-mark" href={home(lang)}>Daily<span className="dot" />Brief</a>
      <p className="foot-line">{t.line}</p>
      <nav aria-label="Footer">
        <a href={at(lang, '/issues')}>{t.archive}</a>
        <a href={at(lang, '/words')}>{t.words}</a>
        <a href="/about" hrefLang="en">{t.about}</a>
        <a href={at(lang, '/privacy')}>{t.privacy}</a>
        <a href={lang === 'zh' ? '/preferences?lang=zh' : '/preferences'}>{t.prefs}</a>
        <a href="/feed.xml">{t.feed}</a>
      </nav>
      <p className="foot-made"><a href={HUB_URL} rel="me author">{t.made}</a></p>
    </footer>
  )
}
