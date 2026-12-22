import { revalidatePath } from 'next/cache'

/** Show a new issue on the site straight away. Never worth failing a send over. */
export function revalidateSite() {
  for (const path of ['/', '/issues', '/zh', '/zh/issues', '/words', '/zh/words', '/feed.xml', '/sitemap.xml']) {
    try { revalidatePath(path) } catch { /* outside a request, or no such page */ }
  }
}
