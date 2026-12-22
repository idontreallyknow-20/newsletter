import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { isAdminPath } from '@/lib/admin-paths'
import { cleanIssue, lostPage } from '@/lib/public-paths'
import { checkSession, COOKIE } from '@/lib/session'

// API routes that need no dashboard session. Matched with a path-segment boundary
// so that e.g. '/api/subscribe' does NOT expose '/api/subscribers' (admin-only PII).
const PUBLIC_API_PREFIXES = [
  '/api/login',
  '/api/subscribe',
  '/api/unsubscribe',
  '/api/logout',
  '/api/setup', // performs its own session check
  '/api/preferences',
  '/api/confirm', // signed, expiring token
  '/api/webhooks/resend', // signed by Resend, checked in the route
  '/api/skip', // signed, date-scoped token
  '/api/drafts/queue', // bearer CRON_SECRET, checked in the route
  '/api/cron', // bearer CRON_SECRET, checked in the route
]

// Pages are public unless they belong to the dashboard; API routes are private
// unless listed above.
function isPublicPath(pathname: string): boolean {
  if (pathname.startsWith('/api/') || pathname === '/api') {
    return PUBLIC_API_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'))
  }
  return !isAdminPath(pathname)
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl

  if (isPublicPath(pathname)) {
    const clean = cleanIssue(pathname)
    if (clean) return NextResponse.redirect(new URL(clean + search, req.url), 308)
    const lost = pathname.startsWith('/api') ? null : lostPage(pathname)
    return lost ? NextResponse.rewrite(new URL(lost, req.url), { status: 404 }) : NextResponse.next()
  }

  const session = await checkSession(req.cookies.get(COOKIE)?.value)
  if (session === 'in') return NextResponse.next()
  if (session === 'unsure') {
    // The pages hold no data of their own, and show what the API answers. Sending someone to sign in would not help.
    return pathname.startsWith('/api/') ? NextResponse.json({ error: 'The database can’t be reached right now. Try again in a minute.' }, { status: 503 }) : NextResponse.next()
  }

  // API routes get a JSON 401; pages redirect to login, preserving destination
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const from = encodeURIComponent(pathname + search)
  return NextResponse.redirect(new URL(`/login?from=${from}`, req.url))
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
