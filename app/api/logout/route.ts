import { NextResponse, type NextRequest } from 'next/server'
import { errorMessage } from '@/lib/cron'
import { checkSession, COOKIE, endSessions } from '@/lib/session'

/** Ends the session everywhere. This address is open to anyone, so only a cookie that still works can do that. */
export async function POST(req: NextRequest) {
  try {
    const session = await checkSession(req.cookies.get(COOKIE)?.value)
    if (session === 'unsure') throw new Error('could not read the session')
    if (session === 'in') await endSessions()
  } catch (err) {
    console.error('[logout]', errorMessage(err))
    return NextResponse.json({ error: 'The database can’t be reached, so you’re still signed in. Try again.' }, { status: 503 })
  }
  const res = NextResponse.json({ success: true })
  res.cookies.set(COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 0, path: '/' })
  return res
}
