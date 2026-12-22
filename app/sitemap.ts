import type { MetadataRoute } from 'next'
import { ARTICLES } from '@/lib/articles'
import { dailyIssues } from '@/lib/archive'
import { isoDate } from '@/lib/copy'
import { SITE_URL } from '@/lib/seo'
import { UPDATED as privacy } from '@/components/site/Privacy'

export const revalidate = 300

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const daily = await dailyIssues(), newest = daily[0]?.date ?? isoDate(ARTICLES[0].date)
  /** Both editions of a page, each naming the other. */
  const twins = (path: string, lastModified?: string): MetadataRoute.Sitemap => {
    const en = `${SITE_URL}${path}`, zh = `${SITE_URL}/zh${path}`
    const alternates = { languages: { 'en-CA': en, 'zh-CN': zh } }
    return [{ url: en, lastModified, alternates }, { url: zh, lastModified, alternates }]
  }
  return [
    ...twins('', newest), ...twins('/issues', newest), ...twins('/words', newest), ...twins('/subscribe'), ...twins('/privacy', privacy),
    { url: `${SITE_URL}/about` },
    ...daily.flatMap(i => (i.hasZh ? twins(`/issues/${i.slug}`, i.date) : [{ url: `${SITE_URL}/issues/${i.slug}`, lastModified: i.date }])),
    ...ARTICLES.map(a => ({ url: `${SITE_URL}/issues/${a.slug}`, lastModified: isoDate(a.date) })),
  ]
}
