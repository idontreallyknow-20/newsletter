import { NextResponse } from 'next/server'
import { createHash, timingSafeEqual } from 'crypto'
import { clearRateLimit, clientIp, rateLimit } from '@/lib/rate-limit'
import { deriveSessionToken } from '@/lib/token'

const digest = (s: string) => createHash('sha256').update(s).digest()

const WINDOW_MS = 15 * 60 * 1000

export async function POST(req: Request) {
  const key = `login:${clientIp(req)}`
  // Shared by every server instance. The table may not exist before the first
  // run on a new database; rateLimit then counts in memory.
  if (!(await rateLimit(key, 5, WINDOW_MS))) {
    return NextResponse.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429, headers: { 'Retry-After': '900' } })
  }

  const body = await req.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  const remember = body?.remember === true
  const stored = process.env.DASHBOARD_PASSWORD ?? ''

  // Compared as hashes, so neither the time nor the length says anything.
  if (!password || !stored || !timingSafeEqual(digest(password), digest(stored))) {
    return NextResponse.json({ error: 'Incorrect password' }, { status: 401 })
  }

  await clearRateLimit(key)

  const sessionToken = deriveSessionToken(stored)
  const res = NextResponse.json({ success: true })
  res.cookies.set('nhq_session', sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}), // 30 days if remember, else session cookie
    path: '/',
  })
  return res
}
