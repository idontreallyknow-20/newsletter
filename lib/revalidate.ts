import { revalidatePath } from 'next/cache'

/** Show a new issue on the site straight away, or a change to the one with this slug. Never worth failing a send over. */
export function revalidateSite(slug?: string) {
  for (const path of ['/', '/issues', '/zh', '/zh/issues', '/words', '/zh/words', '/feed.xml', '/sitemap.xml', '/search.json', '/zh/search.json', ...(slug ? [`/issues/${slug}`, `/zh/issues/${slug}`] : [])]) {
    try { revalidatePath(path) } catch { /* outside a request, or no such page */ }
  }
}
