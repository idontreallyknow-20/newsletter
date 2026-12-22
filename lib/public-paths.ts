// Every address the public site has. Anything else gets the missing page from
// middleware.ts, whole and with a 404. tests/site/routes.test.ts reads the app
// folder and fails when a page is added there and not here.
const PAGES = ['/', '/about', '/confirm', '/issues', '/preferences', '/privacy', '/subscribe', '/unsubscribe', '/unsubscribed', '/words', '/login', '/zh', '/zh/issues', '/zh/privacy', '/zh/subscribe', '/zh/words']

/** The missing page to show for this address, or null when something may live there. */
export function lostPage(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (PAGES.includes(path) || /^(?:\/zh)?\/issues\/[^/]+(?:\/opengraph-image[^/]*)?$/.test(path)) return null
  // Files, share pictures and Next's own addresses look after themselves.
  if (/\/_|\.[a-z0-9]+$|\/(?:opengraph|twitter)-image[^/]*$/i.test(path)) return null
  return /^\/zh(?:\/|$)/.test(path) ? '/zh/lost' : '/lost'
}
