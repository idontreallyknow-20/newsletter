import { Fragment, type ReactNode } from 'react'
import { COPY, SKY, at, dateText, isoDate, type Lang } from '@/lib/copy'
import { SITE_URL, articleJsonLd, breadcrumbJsonLd, shareImage } from '@/lib/seo'
import { unbroken } from '@/lib/find'
import { sourcesIn } from '@/lib/frontpage'
import { blocks, held, minutes } from '@/lib/reading'
import { describe } from '@/lib/describe'
import { byline, speaksAsI } from '@/lib/byline'
import { markdownToHtml } from '@/lib/markdown'
import type { Article } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import type { Pictured } from '@/lib/photos'
import { printed } from '@/lib/printed'
import { topicName } from '@/lib/topics'
import Actions from './Actions'
import Figure from './Figure'
import Footer from './Footer'
import Header from './Header'
import { JsonLd } from './Page'
import Photo from './Photo'
import Phrases from './Phrases'
import SubscribeForm from './SubscribeForm'

export interface Neighbour { href: string; title: string; date: string }

function Frame({ lang, twin, slug, date, kind, by, title, deck, mins, older, newer, children, pictured, sources = [], voice, ld }: {
  lang: Lang; twin?: string; slug: string; date: string; kind: string; by: string; title: string; deck?: string | null; mins: number; older: Neighbour | null; newer: Neighbour | null; children: ReactNode; pictured: Pictured; sources?: ReturnType<typeof sourcesIn>; voice?: boolean; ld: unknown
}) {
  const t = COPY[lang], i = t.issue
  return (
    <>
      <JsonLd data={ld} />
      <Header lang={lang} twin={twin} />
      <main id="main" className="issue">
        <article>
          <header className="issue-top">
            <p className="topic">{topicName(pictured.topic, lang)}</p>
            <h1><Phrases text={title} lang={lang} /></h1>
            {deck && <p className="deck">{deck}</p>}
            <div className="issue-meta">
              <div>
                <p className="folio"><time dateTime={date}>{dateText(date, lang)}</time><span>{kind}{i.comma}{i.minutes(mins)}</span>{twin && <a href={twin} lang={lang === 'zh' ? 'en' : 'zh-CN'} hrefLang={lang === 'zh' ? 'en-CA' : 'zh-CN'}>{lang === 'zh' ? 'Read it in English' : '读中文版'}</a>}</p>
                <p>{by}</p>
              </div>
              <Actions lang={lang} slug={slug} title={title} path={at(lang, `/issues/${slug}`)} />
            </div>
          </header>
          <Photo photo={pictured.photo} lang={lang} sizes="(max-width: 860px) 100vw, 800px" credit first className="issue-pic" />
          <div className="prose">
            {children}
            {sources.length > 0 && <section className="sources" aria-labelledby="sources-h"><h2 id="sources-h">{SKY[lang].sources}</h2><ol>{sources.map(s => <li key={s.href}><a href={s.href} rel="noopener">{s.label}</a> <span>{s.host}</span></li>)}</ol></section>}
            <div className="colophon">{voice && <p>{i.voice}</p>}<p>{i.wrong} {i.wrongBody}</p></div>
          </div>
        </article>
        <section className="issue-join" aria-labelledby="join-h">
          <div><h2 id="join-h">{t.sub.title}</h2><p>{t.sub.body}</p></div>
          <SubscribeForm lang={lang} id="join-issue" latest={newer ?? older ?? undefined} />
        </section>
        <nav className="turn" aria-label={t.nav.archive}>
          {older && <a href={older.href} rel="prev"><span className="when">{i.older}{i.comma}{dateText(older.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{unbroken(older.title)}</strong></a>}
          {newer && <a href={newer.href} rel="next"><span className="when">{i.newer}{i.comma}{dateText(newer.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{unbroken(newer.title)}</strong></a>}
        </nav>
      </main>
      <Footer lang={lang} />
    </>
  )
}

export function Daily({ lang, issue, pictured, older, newer, sentAt, bodyHtml }: { lang: Lang; issue: DailyIssue; pictured: Pictured; older: Neighbour | null; newer: Neighbour | null; sentAt: Date; bodyHtml: string | null }) {
  const zh = lang === 'zh', i = COPY[lang].issue
  const title = zh ? issue.subjectZh! : issue.subject, body = zh ? issue.bodyZh! : issue.body
  const parts = body ? blocks(body) : [], own = zh ? issue.previewTextZh : issue.previewText
  const path = at(lang, `/issues/${issue.slug}`)
  const ld = [
    articleJsonLd({ path, title, description: describe(issue, lang), datePublished: sentAt.toISOString(), section: 'Economics and AI', wordCount: body.split(/\s+/).length, lang, image: shareImage(lang, issue.slug, title).url, ai: byline(issue, lang) === 'by' }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: `${SITE_URL}${zh ? '/zh' : ''}` }, { name: COPY[lang].archive.title, url: `${SITE_URL}${at(lang, '/issues')}` }, { name: title, url: `${SITE_URL}${path}` }]),
  ]
  return (
    <Frame lang={lang} twin={zh ? `/issues/${issue.slug}` : issue.hasZh ? `/zh/issues/${issue.slug}` : undefined} slug={issue.slug} date={issue.date} kind={i.daily} by={i[byline(issue, lang)]} title={title} mins={minutes(body)} older={older} newer={newer} ld={ld} voice={(zh ? issue.writtenByZh : issue.writtenBy) === 'ai' && speaksAsI(issue.date, body)} pictured={pictured} deck={own && printed(own)} sources={sourcesIn(body)}>
      {parts.length ? parts.map((b, n) => <div key={n} className="block" dangerouslySetInnerHTML={{ __html: held(b.html) }} />) : <div dangerouslySetInnerHTML={{ __html: held(bodyHtml ?? '') }} />}
    </Frame>
  )
}

export function Long({ article: a, pictured, older, newer }: { article: Article; pictured: Pictured; older: Neighbour | null; newer: Neighbour | null }) {
  const i = COPY.en.issue, date = isoDate(a.date)
  const words = a.sections.reduce((n, s) => n + s.body.split(/\s+/).length, 0)
  const mid = Math.max(1, Math.floor(a.sections.length / 2))
  const ld = [
    articleJsonLd({ path: `/issues/${a.slug}`, title: a.title, description: a.summary, datePublished: date, section: a.tag, wordCount: words, lang: 'en', image: shareImage('en', a.slug, a.title).url }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: SITE_URL }, { name: COPY.en.archive.title, url: `${SITE_URL}/issues` }, { name: a.title, url: `${SITE_URL}/issues/${a.slug}` }]),
  ]
  return (
    <Frame lang="en" slug={a.slug} date={date} kind={i.long} by={i.byLong} title={a.title} mins={minutes([a.intro, ...a.sections.map(s => `${s.heading ?? ''} ${s.body}`)].join(' '))} older={older} newer={newer} ld={ld} pictured={pictured} deck={a.summary} sources={sourcesIn(a.sections.map(s => s.body).join('\n\n'))}>
      <div className="block"><p><Phrases text={a.intro} lang="en" /></p></div>
      {a.sections.map((s, n) => (
        <Fragment key={n}>
          {n === mid && <Figure figure={a.figure} id={`fig-${a.slug}`} />}
          {s.heading && <h2><Phrases text={s.heading} lang="en" /></h2>}
          <div className="block" dangerouslySetInnerHTML={{ __html: held(markdownToHtml(s.body)) }} />
        </Fragment>
      ))}
    </Frame>
  )
}
