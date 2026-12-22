import { COPY, at, home, type Lang } from '@/lib/copy'
import Finder from './Finder'
import GlideNav from './GlideNav'

/** `twin` is this same page in the other language. Without one, 中文 goes to the closest there is: who runs this on the Chinese front page, or the Chinese archive, which says the piece is in English only. The bar says which language it is in, because a reader's own pages are Chinese inside an English document. `atOnce` is for a page with a button on it: while one page turns into another, presses are lost, so this one just opens. */
export default function Header({ lang, here, twin, front = false, atOnce }: { lang: Lang; here?: 'archive' | 'words' | 'about' | 'subscribe'; twin?: string; front?: boolean; atOnce?: boolean }) {
  const t = COPY[lang].nav
  const other = lang === 'en' ? 'zh' : 'en', near = front || lang === 'zh' ? home(other) : here === 'about' ? '/zh#who-h' : '/zh/issues#english', tag = lang === 'zh' ? 'zh-CN' : 'en-CA'
  return (
    <>
      <a className="jump" href="#main" lang={tag}>{COPY[lang].skip}</a>
      {atOnce && <style>{'@view-transition{navigation:none}'}</style>}
      <header className={`head${front ? ' head--front' : ''}`} lang={tag}>
        <a className="head-mark" href={home(lang)}>Daily<span className="dot" />Brief</a>
        <GlideNav>
          <a href={at(lang, '/issues')} aria-current={here === 'archive' ? 'page' : undefined}>{t.archive}</a>
          <a href={at(lang, '/words')} aria-current={here === 'words' ? 'page' : undefined}>{t.words}</a>
          <a href="/about" hrefLang="en" aria-current={here === 'about' ? 'page' : undefined}>{t.about}</a>
          <a href={twin ?? near} hrefLang={other === 'zh' ? 'zh-CN' : 'en-CA'} lang={other === 'zh' ? 'zh-CN' : 'en-CA'}>{t.other}</a>
        </GlideNav>
        <Finder lang={lang} />
        <a className="btn btn--sun head-sub" href={front ? '#subscribe' : at(lang, '/subscribe')} aria-current={here === 'subscribe' ? 'page' : undefined}>{t.subscribe}</a>
      </header>
    </>
  )
}
