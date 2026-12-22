/**
 * Where to go after signing in: the page that asked, with its query, and only
 * ever on this site. Browsers drop tabs and newlines from an address and read
 * a backslash as a slash, so the address is parsed the way they do it first.
 */
export function returnTo(from: string | null | undefined, fallback = '/dashboard'): string {
  if (!from?.startsWith('/')) return fallback
  try {
    const url = new URL(from, 'https://this.site')
    return url.origin === 'https://this.site' && !url.pathname.startsWith('//') ? url.pathname + url.search : fallback
  } catch { return fallback }
}
