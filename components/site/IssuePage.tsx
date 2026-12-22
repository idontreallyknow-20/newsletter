import type { ReactNode } from 'react'
import { COPY, at, dateText, isoDate, type Lang } from '@/lib/copy'
import { SITE_URL, articleJsonLd, breadcrumbJsonLd } from '@/lib/seo'
import { blocks, minutes } from '@/lib/reading'
import { markdownToHtml } from '@/lib/markdown'
import type { Article } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import Actions from './Actions'
import Figure from './Figure'
import Footer from './Footer'
import Header from './Header'
import { JsonLd } from './Page'
import SubscribeForm from './SubscribeForm'

export interface Neighbour { href: string; title: string; date: string }

function Frame({ lang, twin, slug, date, kind, by, title, mins, older, newer, children, side, ld }: {
  lang: Lang; twin?: string; slug: string; date: string; kind: string; by: string; title: string; mins: number; older: Neighbour | null; newer: Neighbour | null; children: ReactNode; side?: ReactNode; ld: unknown
}) {
  const t = COPY[lang], i = t.issue
  return (
    <>
      <JsonLd data={ld} />
      <span className="reading" aria-hidden="true"><i /></span>
      <Header lang={lang} twin={twin} />
      <main id="main" className="issue">
        <article>
          <header className="issue-top">
            <p className="folio"><span><time dateTime={date}>{dateText(date, lang)}</time></span><span>{kind}, {i.minutes(mins)}</span></p>
            <h1 className={title.length > (lang === 'zh' ? 22 : 62) ? 'is-long' : undefined}>{title}</h1>
            <div className="issue-meta">
              <p>{by}{twin && <> <a href={twin} lang={lang === 'zh' ? 'en' : 'zh-CN'} hrefLang={lang === 'zh' ? 'en-CA' : 'zh-CN'}>{lang === 'zh' ? 'Read it in English' : '读中文版'}</a></>}</p>
              <Actions lang={lang} slug={slug} title={title} path={at(lang, `/issues/${slug}`)} />
            </div>
          </header>
          {side}
          <div className="prose">{children}<p className="fin"><span className="dot" />{i.end}</p></div>
        </article>
        <nav className="turn" aria-label={t.nav.archive}>
          {older ? <a href={older.href} rel="prev"><span className="when">{i.older}, {dateText(older.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{older.title}</strong></a> : <span />}
          {newer ? <a href={newer.href} rel="next"><span className="when">{i.newer}, {dateText(newer.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{newer.title}</strong></a> : <span />}
        </nav>
        <section className="issue-join" aria-labelledby="join-h">
          <div><h2 id="join-h">{t.close.title}</h2><p>{t.sub.body}</p></div>
          <SubscribeForm lang={lang} id="join-issue" />
        </section>
      </main>
      <Footer lang={lang} />
    </>
  )
}

export function Daily({ lang, issue, older, newer, sentAt, bodyHtml }: { lang: Lang; issue: DailyIssue; older: Neighbour | null; newer: Neighbour | null; sentAt: Date; bodyHtml: string | null }) {
  const zh = lang === 'zh', i = COPY[lang].issue
  const title = zh ? issue.subjectZh! : issue.subject, body = zh ? issue.bodyZh! : issue.body
  const parts = body ? blocks(body) : []
  const path = at(lang, `/issues/${issue.slug}`)
  const ld = [
    articleJsonLd({ path, title, description: describe(issue, lang), datePublished: sentAt.toISOString(), section: 'Economics and AI', wordCount: body.split(/\s+/).length, lang, image: `${path}/opengraph-image`, ai: true }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: `${SITE_URL}${zh ? '/zh' : ''}` }, { name: COPY[lang].archive.title, url: `${SITE_URL}${at(lang, '/issues')}` }, { name: title, url: `${SITE_URL}${path}` }]),
  ]
  return (
    <Frame lang={lang} twin={zh ? `/issues/${issue.slug}` : issue.hasZh ? `/zh/issues/${issue.slug}` : undefined} slug={issue.slug} date={issue.date} kind={i.daily} by={i.by} title={title} mins={minutes(body)} older={older} newer={newer} ld={ld}>
      {parts.length ? parts.map((b, n) => (
        <div className="block" key={n}>
          <div dangerouslySetInnerHTML={{ __html: b.html }} />
          {(b.figure || b.notes.length > 0) && (
            <aside className="margin">
              {b.figure && <p className="pull" aria-hidden="true">{b.figure}</p>}
              {b.notes.map(w => <p className="note" key={w.term}><strong>{w.term}</strong> {w.meaning}</p>)}
            </aside>
          )}
        </div>
      )) : <div dangerouslySetInnerHTML={{ __html: bodyHtml ?? '' }} />}
    </Frame>
  )
}

export function Long({ article: a, older, newer }: { article: Article; older: Neighbour | null; newer: Neighbour | null }) {
  const i = COPY.en.issue, date = isoDate(a.date)
  const words = a.sections.reduce((n, s) => n + s.body.split(/\s+/).length, 0)
  const mid = Math.max(1, Math.floor(a.sections.length / 2))
  const ld = [
    articleJsonLd({ path: `/issues/${a.slug}`, title: a.title, description: a.summary, datePublished: date, section: a.tag, wordCount: words, lang: 'en', image: `/issues/${a.slug}/opengraph-image` }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: SITE_URL }, { name: COPY.en.archive.title, url: `${SITE_URL}/issues` }, { name: a.title, url: `${SITE_URL}/issues/${a.slug}` }]),
  ]
  return (
    <Frame lang="en" slug={a.slug} date={date} kind={i.long} by={i.byLong} title={a.title} mins={parseInt(a.readTime)} older={older} newer={newer} ld={ld}>
      <div className="block"><p>{a.intro}</p></div>
      {a.sections.map((s, n) => (
        <div key={n}>
          {n === mid && <Figure figure={a.figure} id={`fig-${a.slug}`} />}
          {s.heading && <h2>{s.heading}</h2>}
          {s.body.split('\n\n').map((p, k) => <div className="block" key={k} dangerouslySetInnerHTML={{ __html: markdownToHtml(p) }} />)}
        </div>
      ))}
    </Frame>
  )
}

/** The first lines of an issue, cut at a word, for search results and share cards. */
export function describe(issue: DailyIssue, lang: Lang): string {
  const own = lang === 'zh' ? issue.previewTextZh : issue.previewText
  if (own) return own
  const first = (lang === 'zh' ? issue.bodyZh ?? '' : issue.body).split(/\n{2,}/)[0].replace(/\*\*/g, '')
  const max = lang === 'zh' ? 78 : 155
  if (first.length <= max) return first
  return lang === 'zh' ? `${first.slice(0, max)}…` : `${first.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`
}
