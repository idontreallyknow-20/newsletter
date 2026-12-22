// Every address the public site has. Anything else gets the missing page from
// middleware.ts, whole and with a 404. tests/site/routes.test.ts reads the app
// folder and fails when a page is added there and not here.
const PAGES = ['/', '/about', '/confirm', '/issues', '/preferences', '/privacy', '/subscribe', '/unsubscribe', '/unsubscribed', '/words', '/login', '/zh', '/zh/issues', '/zh/privacy', '/zh/subscribe', '/zh/words']

/** An issue's address with what the sentence around it left at the end, a full stop, a bracket or a space, comes back without that. */
export function cleanIssue(pathname: string): string | null {
  const [, base, raw] = /^((?:\/zh)?\/issues\/)([^/]+)$/.exec(pathname) ?? []
  if (!raw) return null
  let slug = raw
  try { slug = decodeURIComponent(raw) } catch { /* a % that stands for nothing */ }
  const clean = /^[\w-]+(?=[^\w-]+$)/.exec(slug)?.[0]
  return clean ? base + clean : null
}

/** The missing page to show for this address, or null when something may live there. */
export function lostPage(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  // A % that stands for nothing. Next answers it with a bare 400.
  try { decodeURIComponent(path) } catch { return /^\/zh(?:\/|$)/.test(path) ? '/zh/lost' : '/lost' }
  if (PAGES.includes(path) || /^(?:\/zh)?\/issues\/[^/]+(?:\/opengraph-image[^/]*)?$/.test(path)) return null
  // The one page file there is: Google looks for it to know whose site this is.
  if (/^\/google[0-9a-f]+\.html$/.test(path)) return null
  // Nobody made this site of .html or .php files, so an address like that is a page that isn't here.
  if (/\.(?:[xs]?html?|php\d?|aspx?|jsp|cfm|cgi)$/i.test(path)) return /^\/zh\//.test(path) ? '/zh/lost' : '/lost'
  // Files, share pictures and Next's own addresses look after themselves.
  if (/\/_|\.[a-z0-9]+$|\/(?:opengraph|twitter)-image[^/]*$/i.test(path)) return null
  return /^\/zh(?:\/|$)/.test(path) ? '/zh/lost' : '/lost'
}
