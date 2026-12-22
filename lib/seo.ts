// Everything search engines need to know about Joseph and the newsletter, in one place.
// The apex domain 308-redirects to www on Vercel, so www is the canonical host.
export const SITE_URL = 'https://www.dailybriefhq.com'
export const SITE_NAME = 'Daily Brief'
export const SITE_HANDLE = 'dailybriefhq'
export const AUTHOR_NAME = 'Joseph Leung'
export const AUTHOR_FIRST_NAME = 'Joseph'
export const AUTHOR_FULL_NAME = 'Joseph Wah Sing Leung'

// Joseph's personal hub site. Every project links back to it, and the Person
// entity uses the hub's @id so search engines merge both sites into one person.
export const HUB_URL = 'https://joseph-leung.vercel.app'
// The earlier hub, kept in sameAs so old links still tie to the same person.
export const OLD_HUB_URL = 'https://josephleung-site.vercel.app'
export const PERSON_ID = `${HUB_URL}/#joseph`
export const AUTHOR_DESCRIPTION = 'Joseph Leung is the founder of Daily Brief (dailybriefhq.com), a morning newsletter on economics and AI. He is a Grade 11 student in Richmond Hill, Ontario, and a retired national-level chess player who won the Canadian national team championship three times. His team placed in the top 12 at the Rotman Boardroom case competition, and he is co-founder and CEO of NerfChess.'
export const SITE_DESCRIPTION = 'Daily Brief is a free morning newsletter that explains one story in economics or AI in plain words, with its main sources named. In English and Chinese, between 7:00 and 8:00 AM Toronto time. Run by Joseph Leung.'
export const SITE_DESCRIPTION_ZH = 'Daily Brief是一份免费的晨间通讯，每天早上用大白话讲清楚一条经济或AI新闻，并写明主要来源。中英双语，多伦多时间早上7点到8点之间发出。由Joseph Leung创办。'

// Public chess records. Linked from the About page and the Person entity so a
// search for the name resolves to one person.
export const CHESS_PROFILES = {
  fide: { label: 'FIDE profile', url: 'https://ratings.fide.com/profile/2636654', id: '2636654' },
  cfc: { label: 'CFC profile', url: 'https://www.chess.ca/en/ratings/p/?id=167606', id: '167606' },
  chesscom: { label: 'Chess.com', url: 'https://www.chess.com/member/squeakycrab', id: 'squeakycrab' },
}

export const PROFILE_LINKS = {
  linkedin: 'https://www.linkedin.com/in/joseph-leung-21b3473bb/',
  github: 'https://github.com/idontreallyknow-20',
  lichess: 'https://lichess.org/@/BigTrustedCrabby',
  lichessUltra: 'https://lichess.org/@/UltraAddict2010',
  nerfchess: 'https://nerfchess.com',
}

// Profiles and projects Joseph controls. Search engines use these to tie the
// name to one entity, so keep this list in step with the hub site.
export const SAME_AS: string[] = [
  HUB_URL,
  OLD_HUB_URL,
  PROFILE_LINKS.linkedin,
  PROFILE_LINKS.github,
  CHESS_PROFILES.fide.url,
  CHESS_PROFILES.cfc.url,
  CHESS_PROFILES.chesscom.url,
  PROFILE_LINKS.lichess,
  PROFILE_LINKS.lichessUltra,
  PROFILE_LINKS.nerfchess,
]

export const KNOWS_ABOUT = [
  'Economics', 'Artificial intelligence', 'Macroeconomics', 'Monetary policy', 'Canadian economy',
  'Semiconductors', 'Labour markets', 'Housing markets', 'Chess', 'Business case competitions',
]

export function personJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': PERSON_ID,
    name: AUTHOR_NAME,
    givenName: AUTHOR_FIRST_NAME,
    familyName: 'Leung',
    alternateName: [AUTHOR_FULL_NAME, 'Wah Sing Leung'],
    url: HUB_URL,
    image: `${SITE_URL}/joseph.jpg`,
    description: AUTHOR_DESCRIPTION,
    jobTitle: ['Founder, Daily Brief', 'Co-founder and CEO, NerfChess'],
    birthDate: '2010',
    identifier: [
      { '@type': 'PropertyValue', propertyID: 'FIDE ID', value: CHESS_PROFILES.fide.id, url: CHESS_PROFILES.fide.url },
      { '@type': 'PropertyValue', propertyID: 'CFC ID', value: CHESS_PROFILES.cfc.id, url: CHESS_PROFILES.cfc.url },
    ],
    memberOf: [
      { '@type': 'Organization', name: 'Chess Federation of Canada', url: 'https://www.chess.ca' },
      { '@type': 'Organization', name: 'FIDE', url: 'https://www.fide.com' },
    ],
    homeLocation: { '@type': 'Place', name: 'Richmond Hill, Ontario, Canada' },
    nationality: { '@type': 'Country', name: 'Canada' },
    knowsAbout: KNOWS_ABOUT,
    knowsLanguage: ['en', 'zh'],
    award: ['Three-time Canadian national team chess champion', 'Top 12, Rotman Boardroom case competition'],
    alumniOf: { '@type': 'EducationalOrganization', name: 'York Region District School Board' },
    sameAs: [...SAME_AS, `${SITE_URL}/about`],
    worksFor: { '@id': `${SITE_URL}/#publication` },
  }
}

/** The picture shown when a page is shared, at an address that stays the same. */
export const shareImage = (lang: 'en' | 'zh', slug: string | null, alt: string) => ({ url: `/share/${lang === 'zh' ? 'zh/' : ''}${slug ?? 'daily-brief'}.png`, width: 1200, height: 630, type: 'image/png', alt })

export function publicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': ['Organization', 'NewsMediaOrganization'],
    '@id': `${SITE_URL}/#publication`,
    name: SITE_NAME,
    alternateName: [SITE_HANDLE, 'Daily Brief HQ', 'dailybriefhq.com', 'Daily Brief by Joseph Leung'],
    url: SITE_URL,
    logo: `${SITE_URL}/share/daily-brief.png`,
    founder: { '@id': PERSON_ID },
    description: SITE_DESCRIPTION,
  }
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: `${SITE_NAME} by ${AUTHOR_NAME}`,
    alternateName: [SITE_HANDLE, 'Daily Brief HQ', 'dailybriefhq.com'],
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: ['en', 'zh'],
    publisher: { '@id': `${SITE_URL}/#publication` },
    author: { '@id': PERSON_ID },
    creator: { '@id': PERSON_ID },
  }
}

export function articleJsonLd(a: { path: string; title: string; description: string; datePublished: string; section: string; wordCount?: number; lang: 'en' | 'zh'; image: string; ai?: boolean }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    '@id': `${SITE_URL}${a.path}`,
    headline: a.title,
    description: a.description,
    datePublished: a.datePublished,
    dateModified: a.datePublished,
    articleSection: a.section,
    wordCount: a.lang === 'en' ? a.wordCount : undefined,
    inLanguage: a.lang === 'zh' ? 'zh-CN' : 'en-CA',
    isAccessibleForFree: true,
    mainEntityOfPage: `${SITE_URL}${a.path}`,
    image: [`${SITE_URL}${a.image}`],
    // When AI drafted it, the publication signs it and a person is named as editor.
    ...(a.ai
      ? { author: { '@id': `${SITE_URL}/#publication`, '@type': 'Organization', name: SITE_NAME, url: SITE_URL }, editor: { '@id': PERSON_ID, '@type': 'Person', name: AUTHOR_NAME, url: HUB_URL } }
      : { author: { '@id': PERSON_ID, '@type': 'Person', name: AUTHOR_NAME, url: HUB_URL } }),
    publisher: { '@id': `${SITE_URL}/#publication`, '@type': 'Organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: `${SITE_URL}/share/daily-brief.png` } },
  }
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  }
}

export function toIsoDate(dateStr: string): string {
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? dateStr : d.toISOString().slice(0, 10)
}
