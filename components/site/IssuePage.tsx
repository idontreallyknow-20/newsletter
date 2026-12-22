import { Fragment, type ReactNode } from 'react'
import { COPY, SKY, at, dateText, isoDate, type Lang } from '@/lib/copy'
import { SITE_URL, articleJsonLd, breadcrumbJsonLd, shareImage } from '@/lib/seo'
import { issueNumber, sourcesIn } from '@/lib/frontpage'
import { blocks, minutes } from '@/lib/reading'
import { describe } from '@/lib/describe'
import { byline, speaksAsI } from '@/lib/byline'
import { markdownToHtml } from '@/lib/markdown'
import type { Article } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import type { Cover } from '@/lib/covers'
import Spot from './art/Spot'
import { pieceOf, places, pulled, type Piece } from './art/place'
import { SPOTS } from './art/spots'
import Actions from './Actions'
import Contents from './Contents'
import Figure from './Figure'
import Footer from './Footer'
import Header from './Header'
import { headline } from './LongReads'
import { JsonLd } from './Page'
import Sky, { Big, skyOn } from './Sky'
import Phrases from './Phrases'
import SubscribeForm from './SubscribeForm'

export interface Neighbour { href: string; title: string; date: string }

function Frame({ lang, twin, slug, date, kind, by, title, mins, older, newer, children, figure, cover, contents, sources = [], voice, ld }: {
  lang: Lang; twin?: string; slug: string; date: string; kind: string; by: string; title: string; mins: number; older: Neighbour | null; newer: Neighbour | null; children: ReactNode; figure: { value: string; label: string; short: string | null } | null; cover?: Cover; contents: { id: string; text: string }[]; sources?: ReturnType<typeof sourcesIn>; voice?: boolean; ld: unknown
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
            <Sky wide sky={skyOn(date)} date={date} cover={cover} className="scene-sky">{figure && <Big figure={figure.value} label={figure.short} className="scene-n" />}</Sky>
            <p className="folio"><span><time dateTime={date}>{dateText(date, lang)}</time></span><span>{kind}{i.comma}{i.minutes(mins)}</span></p>
            <h1 className={title.length > (lang === 'zh' ? 22 : 62) ? 'is-long' : undefined}><Phrases text={title} lang={lang} /></h1>
            {figure && <p className={figure.short ? 'sr' : 'scene-label'}>{figure.short ? `${figure.value}${i.comma}${figure.short}` : figure.label}</p>}
            <div className="issue-meta">
              <div><p>{by}{twin && <> <a href={twin} lang={lang === 'zh' ? 'en' : 'zh-CN'} hrefLang={lang === 'zh' ? 'en-CA' : 'zh-CN'}>{lang === 'zh' ? 'Read it in English' : '读中文版'}</a></>}</p>{voice && <p className="voice">{i.voice}</p>}</div>
              <Actions lang={lang} slug={slug} title={title} path={at(lang, `/issues/${slug}`)} />
            </div>
          </header>
          <div className="read">
            {contents.length > 1 && <Contents title={i.inThis} items={contents} />}
            <div className="prose">
              {children}
              {sources.length > 0 && <section className="sources" aria-labelledby="sources-h"><h2 id="sources-h">{SKY[lang].sources}</h2><ol>{sources.map(s => <li key={s.href}><a href={s.href} rel="noopener">{s.label}</a> <span>{s.host}</span></li>)}</ol></section>}
              <p className="fin"><span className="dot" />{i.end}</p>
            </div>
          </div>
        </article>
        <section className="issue-join" aria-labelledby="join-h">
          <div><h2 id="join-h">{t.sub.title}</h2><p>{t.sub.body}</p><SubscribeForm lang={lang} id="join-issue" latest={newer ?? older ?? undefined} /></div>
          <div className="issue-next">
          <Spot cover={cover ?? 'street'} n={SPOTS[cover ?? 'street'].length - 1} />
          <nav className="turn" aria-label={t.nav.archive}>
            {newer && <a href={newer.href} rel="next"><span className="when">{i.newer}{i.comma}{dateText(newer.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{newer.title}</strong></a>}
            {older && <a href={older.href} rel="prev"><span className="when">{i.older}{i.comma}{dateText(older.date, lang, { month: 'short', day: 'numeric' })}</span><strong>{older.title}</strong></a>}
          </nav>
          </div>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  )
}

/** The parts of an issue with its moments between them. */
function set(parts: (Piece & { say?: string; node: ReactNode })[], cover?: Cover, over?: string) {
  const scene = cover ?? 'street', at = places(parts, SPOTS[scene]), pull = pulled(parts, [...at.keys()], over)
  return parts.map((p, i) => <Fragment key={i}>{at.has(i) && <Spot cover={scene} n={at.get(i)!} />}{pull?.at === i && <div className="pull" aria-hidden="true"><Big figure={pull.figure} /></div>}{p.node}</Fragment>)
}

export function Daily({ lang, issue, cover, older, newer, sentAt, bodyHtml }: { lang: Lang; issue: DailyIssue; cover?: Cover; older: Neighbour | null; newer: Neighbour | null; sentAt: Date; bodyHtml: string | null }) {
  const zh = lang === 'zh', i = COPY[lang].issue
  const title = zh ? issue.subjectZh! : issue.subject, body = zh ? issue.bodyZh! : issue.body
  const parts = body ? blocks(body) : [], n = issueNumber({ ...issue, body })
  const path = at(lang, `/issues/${issue.slug}`)
  const ld = [
    articleJsonLd({ path, title, description: describe(issue, lang), datePublished: sentAt.toISOString(), section: 'Economics and AI', wordCount: body.split(/\s+/).length, lang, image: shareImage(lang, issue.slug, title).url, ai: byline(issue, lang) === 'by' }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: `${SITE_URL}${zh ? '/zh' : ''}` }, { name: COPY[lang].archive.title, url: `${SITE_URL}${at(lang, '/issues')}` }, { name: title, url: `${SITE_URL}${path}` }]),
  ]
  return (
    <Frame lang={lang} twin={zh ? `/issues/${issue.slug}` : issue.hasZh ? `/zh/issues/${issue.slug}` : undefined} slug={issue.slug} date={issue.date} kind={i.daily} by={i[byline(issue, lang)]} title={title} mins={minutes(body)} older={older} newer={newer} ld={ld} voice={(zh ? issue.writtenByZh : issue.writtenBy) === 'ai' && speaksAsI(issue.date, body)} cover={cover} figure={n && { value: n.figure, label: n.text, short: n.label }} contents={parts.flatMap((b, k) => (b.heading ? [{ id: `part-${k}`, text: b.heading }] : []))} sources={sourcesIn(body)}>
      {parts.length ? set(parts.map((b, n) => ({ ...pieceOf(b.html, b.heading !== null), say: b.html.replace(/<[^>]+>/g, ''), node: <div className="block" id={b.heading ? `part-${n}` : undefined} dangerouslySetInnerHTML={{ __html: b.html }} /> })), cover, issueNumber({ ...issue, body })?.figure) : <div dangerouslySetInnerHTML={{ __html: bodyHtml ?? '' }} />}
    </Frame>
  )
}

export function Long({ article: a, cover, older, newer }: { article: Article; cover?: Cover; older: Neighbour | null; newer: Neighbour | null }) {
  const i = COPY.en.issue, date = isoDate(a.date)
  const words = a.sections.reduce((n, s) => n + s.body.split(/\s+/).length, 0)
  const mid = Math.max(1, Math.floor(a.sections.length / 2))
  const ld = [
    articleJsonLd({ path: `/issues/${a.slug}`, title: a.title, description: a.summary, datePublished: date, section: a.tag, wordCount: words, lang: 'en', image: shareImage('en', a.slug, a.title).url }),
    breadcrumbJsonLd([{ name: 'Daily Brief', url: SITE_URL }, { name: COPY.en.archive.title, url: `${SITE_URL}/issues` }, { name: a.title, url: `${SITE_URL}/issues/${a.slug}` }]),
  ]
  return (
    <Frame lang="en" slug={a.slug} date={date} kind={i.long} by={i.byLong} title={a.title} mins={minutes([a.intro, ...a.sections.map(s => `${s.heading ?? ''} ${s.body}`)].join(' '))} older={older} newer={newer} ld={ld} cover={cover} figure={headline(a)} contents={a.sections.flatMap((s, n) => (s.heading ? [{ id: `part-${n}`, text: s.heading }] : []))} sources={sourcesIn(a.sections.map(s => s.body).join('\n\n'))}>
      {set([
        { kind: 'text', size: a.intro.length, node: <div className="block"><p>{a.intro}</p></div> },
        ...a.sections.flatMap((s, n) => [
          ...(n === mid ? [{ kind: 'other' as const, size: 0, node: <Figure figure={a.figure} id={`fig-${a.slug}`} /> }] : []),
          ...(s.heading ? [{ kind: 'head' as const, size: s.heading.length, node: <h2 id={`part-${n}`}>{s.heading}</h2> }] : []),
          ...s.body.split('\n\n').map(p => { const html = markdownToHtml(p); return { ...pieceOf(html, false), say: p, node: <div className="block" dangerouslySetInnerHTML={{ __html: html }} /> } }),
        ]),
      ], cover, headline(a)?.value)}
    </Frame>
  )
}
