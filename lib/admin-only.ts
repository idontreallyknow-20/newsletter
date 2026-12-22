// A second lock on the dashboard's API routes. middleware.ts already turns
// away anyone without a session, but if a Next.js bug ever lets a request
// skip the middleware (it has happened before, CVE-2025-29927), these routes
// would hand out the reader list. So each one checks the session itself too.
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { checkSession, COOKIE } from '@/lib/session'

/** null when the dashboard is signed in, otherwise the answer to send back. */
export async function adminOnly(): Promise<NextResponse | null> {
  const session = await checkSession((await cookies()).get(COOKIE)?.value)
  if (session === 'in') return null
  if (session === 'unsure') return NextResponse.json({ error: 'The database can’t be reached right now. Try again in a minute.' }, { status: 503 })
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
