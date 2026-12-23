import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { fonts } from '@/app/fonts'
import { at, type Lang } from '@/lib/copy'
import { SITE_DESCRIPTION, SITE_DESCRIPTION_ZH, SITE_NAME, SITE_URL, AUTHOR_NAME, HUB_URL, personJsonLd, publicationJsonLd, websiteJsonLd, shareImage } from '@/lib/seo'
import { TRAVEL } from '@/lib/travel'
import { COUNT_VISITS } from '@/lib/visits'
import '@/app/site.css'
import '@/app/kit.css'

/** The whole document. English and Chinese each get their own, so <html lang> is always true. */
export default function Page({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html lang={lang === 'zh' ? 'zh-CN' : 'en-CA'} className={fonts}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: TRAVEL }} />
        {children}
        <JsonLd data={[personJsonLd(), publicationJsonLd(), websiteJsonLd()]} />
        {process.env.ON_VERCEL && <script dangerouslySetInnerHTML={{ __html: COUNT_VISITS }} />}
      </body>
    </html>
  )
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}

export const siteViewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: light)', color: '#e6e8e4' }, { media: '(prefers-color-scheme: dark)', color: '#0f1527' }] }

const TITLE = { en: 'Daily Brief: the economy and AI, explained at 7 AM', zh: 'Daily Brief：每天早上7点，把经济和AI讲清楚' }

export function siteMetadata(lang: Lang): Metadata {
  const description = lang === 'zh' ? SITE_DESCRIPTION_ZH : SITE_DESCRIPTION
  const title = TITLE[lang]
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s | ${SITE_NAME}` },
    description, applicationName: SITE_NAME, publisher: SITE_NAME, creator: AUTHOR_NAME,
    authors: [{ name: AUTHOR_NAME, url: HUB_URL }],
    openGraph: { siteName: SITE_NAME, type: 'website', locale: lang === 'zh' ? 'zh_CN' : 'en_CA', title, description, images: [shareImage(lang, null, title)] },
    twitter: { card: 'summary_large_image' },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
    category: 'news',
  }
}

/** One page that exists in both languages, shared under its own name and not the front page's. */
export function pageMetadata(lang: Lang, path: string, title: string, description: string): Metadata {
  return {
    title, description, alternates: pair(lang, path, at('zh', path)),
    openGraph: { siteName: SITE_NAME, type: 'website', locale: lang === 'zh' ? 'zh_CN' : 'en_CA', url: at(lang, path), title, description, images: [shareImage(lang, null, TITLE[lang])] },
  }
}

/** Canonical address and the pair in the other language, for one page. */
export function pair(lang: Lang, en: string | null, zh: string | null): Metadata['alternates'] {
  const languages: Record<string, string> = {}
  if (en && zh) { languages['en-CA'] = en; languages['zh-CN'] = zh; languages['x-default'] = en }
  return { canonical: (lang === 'zh' ? zh : en) ?? undefined, ...(en && zh ? { languages } : {}), types: { 'application/rss+xml': [{ url: '/feed.xml', title: 'Daily Brief' }] } }
}
