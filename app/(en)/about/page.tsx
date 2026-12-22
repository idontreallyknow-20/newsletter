import type { Metadata } from 'next'
import fs from 'fs'
import path from 'path'
import PublicNav from '@/components/PublicNav'
import SmoothScroll from '@/components/SmoothScroll'
import PageMotion from '@/components/PageMotion'
import Reveal from '@/components/Reveal'
import SiteFooter from '@/components/SiteFooter'
import PublicSubscribeForm from '@/components/PublicSubscribeForm'
import { ARTICLES } from '@/lib/articles'
import { SITE_URL, HUB_URL, PERSON_ID, AUTHOR_DESCRIPTION, CHESS_PROFILES, PROFILE_LINKS, personJsonLd, breadcrumbJsonLd } from '@/lib/seo'

export const metadata: Metadata = {
  title: { absolute: 'About Joseph Leung | Founder of Daily Brief, Richmond Hill' },
  description: AUTHOR_DESCRIPTION,
  alternates: { canonical: '/about' },
  openGraph: { title: 'About Joseph Leung', description: AUTHOR_DESCRIPTION, type: 'profile', url: '/about', images: [{ url: '/opengraph-image', width: 1200, height: 630 }] },
}

export default function AboutPage() {
  const hasPortrait = fs.existsSync(path.join(process.cwd(), 'public', 'joseph.jpg'))
  const hasTeam = fs.existsSync(path.join(process.cwd(), 'public', 'boardroom-team.jpg'))
  const ld = [
    { ...personJsonLd(), mainEntityOfPage: `${SITE_URL}/about` },
    { '@context': 'https://schema.org', '@type': 'ProfilePage', mainEntity: { '@id': PERSON_ID }, url: `${SITE_URL}/about` },
    breadcrumbJsonLd([{ name: 'Daily Brief', url: SITE_URL }, { name: 'About Joseph Leung', url: `${SITE_URL}/about` }]),
  ]
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <SmoothScroll />
      <PageMotion />
      <PublicNav />
      <main className="simple" id="main-content">
        <div className="wrap about-grid">
          <div className="about-photos">
            <div className="portrait">
              {hasPortrait
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src="/joseph.jpg" alt="Joseph Leung, writer of Daily Brief, in Richmond Hill, Ontario" width={841} height={1036} />
                : <div className="portrait-mono" aria-hidden="true"><span>J.</span></div>}
              <div className="portrait-cap"><span className="t-mono">Joseph Leung</span><span className="t-mono">Richmond Hill, ON</span></div>
            </div>
            {hasTeam && (
              <Reveal>
                <figure className="team-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/boardroom-team.jpg" alt="Joseph Leung and his team in suits at the Rotman Boardroom case competition" width={960} height={720} loading="lazy" decoding="async" />
                  <figcaption>My team at Rotman&apos;s Boardroom case competition. We finished top 12.</figcaption>
                </figure>
              </Reveal>
            )}
          </div>
          <article className="about about-hero">
            <p className="eyebrow">About</p>
            <h1 className="t-display">Joseph Leung writes Daily Brief.</h1>
            <p className="copy">I am Joseph Leung, a Grade 11 student in Richmond Hill, Ontario. Every school morning I write a short newsletter on economics and AI, send it to readers in English and Chinese, and then go to first period.</p>
            <p className="copy">Before this I played chess at the national level. I won the national team championship three times and retired from tournament play to spend the same hours on this. The habit carried over: sit with a position until you understand it, and do not publish a claim that will not survive a second look.</p>
            <p className="copy">The plan is Rotman Commerce at the University of Toronto, then companies of my own. I treat this newsletter as the first one: a product, a reader base, and a deadline every morning.</p>
            <dl className="ledger">
              <div className="ledger-row"><dt className="t-mono">Name</dt><dd>Joseph Leung (full name Joseph Wah Sing Leung)</dd></div>
              <div className="ledger-row"><dt className="t-mono">Based in</dt><dd>Richmond Hill, Ontario, Canada</dd></div>
              <div className="ledger-row"><dt className="t-mono">School</dt><dd>Grade 11, York Region District School Board</dd></div>
              <div className="ledger-row"><dt className="t-mono">Chess</dt><dd>Three-time national team champion; national-level competitor, retired. Records: <a href={CHESS_PROFILES.fide.url} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>FIDE</a>, <a href={CHESS_PROFILES.cfc.url} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>CFC</a>, <a href={CHESS_PROFILES.chesscom.url} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>Chess.com</a></dd></div>
              <div className="ledger-row"><dt className="t-mono">Business</dt><dd>Top 12 team, Rotman Boardroom case competition (Rotman Commerce, University of Toronto)</dd></div>
              <div className="ledger-row"><dt className="t-mono">Writes about</dt><dd>Monetary policy, the Canadian economy, AI economics, semiconductors, labour and housing markets</dd></div>
              <div className="ledger-row"><dt className="t-mono">Issues published</dt><dd>{ARTICLES.length} weekly issues plus the daily brief</dd></div>
              <div className="ledger-row"><dt className="t-mono">Site</dt><dd>dailybriefhq.com, also written as dailybriefhq or Daily Brief HQ</dd></div>
              <div className="ledger-row"><dt className="t-mono">Elsewhere</dt><dd><a href={HUB_URL} rel="me" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>joseph-leung.vercel.app</a>, <a href={PROFILE_LINKS.linkedin} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>LinkedIn</a>, <a href={PROFILE_LINKS.github} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>GitHub</a>, <a href={PROFILE_LINKS.lichess} rel="me noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>Lichess</a>, and <a href={PROFILE_LINKS.nerfchess} rel="noopener" target="_blank" style={{ textDecoration: 'none', borderBottom: '1px solid currentColor' }}>NerfChess</a>, a chess variant I co-founded and run as CEO</dd></div>
              <div className="ledger-row"><dt className="t-mono">Contact</dt><dd>Reply to any issue. I read every reply.</dd></div>
            </dl>
            <div style={{ marginTop: 40 }}>
              <p className="eyebrow">Subscribe</p>
              <PublicSubscribeForm id="sub-about" />
            </div>
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
