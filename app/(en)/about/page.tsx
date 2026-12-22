import type { Metadata } from 'next'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import SubscribeForm from '@/components/site/SubscribeForm'
import { JsonLd, pair } from '@/components/site/Page'
import { COPY } from '@/lib/copy'
import { ARTICLES } from '@/lib/articles'
import { SITE_URL, HUB_URL, PERSON_ID, CHESS_PROFILES, PROFILE_LINKS, breadcrumbJsonLd, shareImage } from '@/lib/seo'

const description = 'Who runs Daily Brief and how an issue gets made. Joseph Leung is the founder of Daily Brief and co-founder and CEO of NerfChess, in Ontario, Canada.'

export const revalidate = 300 // the form names the weekly day

export const metadata: Metadata = {
  title: 'About Joseph Leung and Daily Brief',
  description,
  alternates: pair('en', '/about', null),
  openGraph: { title: 'About Joseph Leung and Daily Brief', description, type: 'profile', url: '/about', siteName: 'Daily Brief', locale: 'en_CA', images: [shareImage('en', null, 'Daily Brief: the economy and AI, explained at 7 AM')] },
}

const out = { rel: 'me noopener', target: '_blank' } as const

export default function AboutPage() {
  return (
    <>
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'ProfilePage', url: `${SITE_URL}/about`, mainEntity: { '@id': PERSON_ID } },
        breadcrumbJsonLd([{ name: 'Daily Brief', url: SITE_URL }, { name: 'About', url: `${SITE_URL}/about` }]),
      ]} />
      <Header lang="en" here="about" />
      <main id="main" className="about">
        <div className="about-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/joseph.jpg" alt="Joseph Leung in profile, in a dark suit, hand to chin" width={841} height={1036} />
          <div>
            <h1 className="page-h">Joseph Leung runs Daily Brief.</h1>
            <p className="page-p">I’m a Grade 11 student in Richmond Hill, Ontario. Daily Brief takes one story in economics or AI each morning and explains it in plain words, in English and Chinese.</p>
            <p className="page-p">Before this I played chess at the national level. I won the national team championship three times, then retired from tournament play to spend the same hours on this.</p>
          </div>
        </div>

        <section className="made" aria-labelledby="made-h">
          <h2 id="made-h">How an issue gets made</h2>
          <ol>
            <li><b>Night</b><div><h3>It gets written</h3><p>When I write it, it carries my name. When I don’t, AI drafts it at 2:41 AM from what was reported in the last two days, to a set of rules I keep. Either way the main sources are named, and the line under the headline says who wrote it. Every daily issue up to December 17, 2026 was drafted with AI.</p></div></li>
            <li><b>4:00</b><div><h3>By then it has reached me</h3><p>The finished issue is in my inbox by 4:00 (by 5:00 in summer), with a link to stop it. If I stop it, nothing goes out that day, and the calendar shows a gap.</p></div></li>
            <li><b>7:00</b><div><h3>It goes out</h3><p>Before 8:00, English and Chinese together, to your inbox and to this site. The long reads are separate: {ARTICLES.length} pieces from May and June 2026, one question each.</p></div></li>
          </ol>
          <p className="made-fix">Emails can’t be changed once they’re sent. Mistakes get corrected here.</p>
        </section>

        <div className="about-more">
          <dl>
            <div><dt>Chess</dt><dd>Three-time national team champion, retired. Records at <a href={CHESS_PROFILES.fide.url} {...out}>FIDE</a>, the <a href={CHESS_PROFILES.cfc.url} {...out}>Chess Federation of Canada</a> and <a href={CHESS_PROFILES.chesscom.url} {...out}>Chess.com</a>.</dd></div>
            <div><dt>Building</dt><dd><a href={PROFILE_LINKS.nerfchess} rel="noopener" target="_blank">NerfChess</a>, a chess variant I co-founded and run as CEO.</dd></div>
            <div><dt>Business</dt><dd>Top 12 team at the Rotman Boardroom case competition. The plan is Rotman Commerce at the University of Toronto, then companies of my own.</dd></div>
            <div><dt>School</dt><dd>Grade 11, York Region District School Board.</dd></div>
            <div><dt>Elsewhere</dt><dd><a href={HUB_URL} rel="me">My site</a>, <a href={PROFILE_LINKS.linkedin} {...out}>LinkedIn</a>, <a href={PROFILE_LINKS.github} {...out}>GitHub</a>, <a href={PROFILE_LINKS.lichess} {...out}>Lichess</a>.</dd></div>
          </dl>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/boardroom-team.jpg" alt="Joseph Leung and his team in suits at the Rotman Boardroom case competition" width={960} height={720} loading="lazy" decoding="async" />
            <figcaption>My team at the Boardroom competition. We finished in the top 12.</figcaption>
          </figure>
        </div>
        <section className="issue-join" aria-labelledby="join-h"><div><h2 id="join-h">{COPY.en.close.title}</h2></div><SubscribeForm lang="en" id="join-about" /></section>
      </main>
      <Footer lang="en" />
    </>
  )
}
