/// <reference types="vite/client" />
// Real route handlers, a real Postgres (PGlite, in memory) and a pretend
// Resend. Nothing in here can reach the network or a live database.
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeEach, afterEach, vi } from 'vitest'

export const SECRET = 'test-email-secret-0123456789abcdef'
export const PASSWORD = 'dashboard-password'
export const CRON = 'cron-secret'
export const BASE = 'https://brief.test'

export interface SentMail { to: string[]; subject: string; html: string; text?: string; from: string; reply_to?: string | string[]; headers?: Record<string, string>; id: string; key: string | null }
type Fail = { status: number; body: Record<string, unknown>; headers?: Record<string, string> }
type Plan = (call: { n: number; path: string; mails: SentMail[]; key: string | null }) => Fail | 'network' | 'lost-reply' | null | void

export const resend = {
  mails: [] as SentMail[],
  calls: [] as { path: string; count: number; key: string | null }[],
  plan: null as Plan | null,
  /** index -> message, for permissive batches */
  rejectAddresses: new Set<string>(),
  seen: new Map<string, { body: string; reply: unknown }>(),
  reset() { this.mails = []; this.calls = []; this.plan = null; this.rejectAddresses.clear(); this.seen.clear() },
  to(address: string) { return this.mails.filter(m => m.to.includes(address)) },
}

let pg: PGlite
// vi.resetModules() (a cold start) must not lose the database, so it lives on globalThis.
type World = { __emailDb?: ReturnType<typeof drizzle> }
export const db = new Proxy({} as ReturnType<typeof drizzle>, { get: (_t, k) => {
  const d = (globalThis as World).__emailDb as unknown as Record<string | symbol, unknown>
  const v = d[k]
  return typeof v === 'function' ? v.bind(d) : v
} })
export const sql = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await pg.query<T>(q, p)).rows

const realFetch = globalThis.fetch
function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

/** Resend's documented behaviour: idempotency keys, permissive batches, error shapes. */
async function fakeResend(url: string, init: RequestInit): Promise<Response> {
  const path = new URL(url).pathname
  const headers = new Headers(init.headers)
  const key = headers.get('idempotency-key')
  const body = String(init.body ?? '')
  const list = path.endsWith('/batch') ? JSON.parse(body) : [JSON.parse(body)]
  if (!path.startsWith('/emails')) return json(200, { id: 'contact' })
  const n = resend.calls.push({ path, count: list.length, key })
  const fail = resend.plan?.({ n, path, mails: list, key })
  if (fail === 'network') throw new TypeError('fetch failed')
  if (fail && fail !== 'lost-reply') return json(fail.status, fail.body, fail.headers)
  if (key && resend.seen.has(key)) {
    if (fail === 'lost-reply') throw new TypeError('socket hang up')
    const prior = resend.seen.get(key)!
    return prior.body === body ? json(200, prior.reply) : json(409, { statusCode: 409, name: 'invalid_idempotent_request', message: 'Same key, different payload' })
  }
  const errors: { index: number; message: string }[] = []
  const data: { id: string }[] = []
  list.forEach((m: SentMail, index: number) => {
    if (m.to.some(t => resend.rejectAddresses.has(t))) { errors.push({ index, message: 'Invalid `to` field.' }); return }
    const id = `re_${resend.mails.length + 1}`
    resend.mails.push({ ...m, id, key }); data.push({ id })
  })
  if (errors.length && headers.get('x-batch-validation') !== 'permissive') {
    resend.mails.splice(resend.mails.length - data.length)
    return json(422, { statusCode: 422, name: 'validation_error', message: errors[0].message })
  }
  const reply = path.endsWith('/batch') ? { data, ...(headers.get('x-batch-validation') === 'permissive' ? { errors } : {}) } : { id: data[0]?.id }
  if (key) resend.seen.set(key, { body, reply })
  if (fail === 'lost-reply') throw new TypeError('socket hang up')
  return json(200, reply)
}

export function useEmailWorld() {
  beforeEach(async () => {
    vi.resetModules()
    resend.reset()
    pg = await fresh()
    ;(globalThis as World).__emailDb = drizzle(pg)
    process.env.EMAIL_TOKEN_SECRET = SECRET
    process.env.DASHBOARD_PASSWORD = PASSWORD
    process.env.CRON_SECRET = CRON
    process.env.RESEND_API_KEY = 're_test'
    process.env.FROM_EMAIL = 'brief@example.com'
    process.env.OWNER_EMAIL = 'owner@example.com'
    process.env.NEXT_PUBLIC_BASE_URL = BASE
    process.env.RESEND_WEBHOOK_SECRET = 'whsec_' + Buffer.from('webhook-secret-key-123456').toString('base64')
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.RESEND_AUDIENCE_ID
    vi.stubGlobal('fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.startsWith('https://api.resend.com')) return fakeResend(url, init)
      if (url.includes('githubusercontent.com') || url.includes('api.github.com')) return json(404, {})
      throw new Error('blocked in tests: ' + url)
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // Wait for nothing: backoff is recorded, not slept.
    const clocks = import.meta.glob('../../lib/clock.ts')
    for (const load of Object.values(clocks)) {
      const { clock } = await load() as { clock: { sleep: (ms: number) => Promise<void> } }
      clock.sleep = async () => {}
    }
    const { ensureSchema } = await import('@/lib/ensure-schema')
    await ensureSchema()
  })
  afterEach(async () => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    globalThis.fetch = realFetch
    await pg.close()
  })
}

// Starting Postgres takes about a second, so start it once per file and copy.
let template: Blob | File | null = null
async function fresh() {
  if (!template) { const p = await PGlite.create(); template = await p.dumpDataDir('none'); await p.close() }
  return PGlite.create({ loadDataDir: template })
}

/** Wait for work the route scheduled for after its response. */
export async function settle() {
  const mods = import.meta.glob('../../lib/background.ts')
  for (const load of Object.values(mods)) await ((await load()) as { settled: () => Promise<void> }).settled()
}

export function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}
export function form(path: string, fields: Record<string, string>, headers: Record<string, string> = {}) {
  return new Request(BASE + path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '203.0.113.9', ...headers }, body: new URLSearchParams(fields).toString() })
}
export const get = (path: string, headers: Record<string, string> = {}) => new Request(BASE + path, { headers: { 'x-forwarded-for': '203.0.113.9', ...headers } })
export const cronGet = (path: string) => get(path, { authorization: `Bearer ${CRON}` })

export async function subscribe(body: unknown, ip = '203.0.113.9') {
  const { POST } = await import('@/app/api/subscribe/route')
  const res = await POST(post('/api/subscribe', body, { 'x-forwarded-for': ip }))
  await settle()
  return { status: res.status, body: await res.json() }
}
export async function addReader(email: string, o: { status?: string; language?: string; frequency?: string } = {}) {
  await sql(`INSERT INTO subscribers (email, status, language, frequency) VALUES ($1,$2,$3,$4)`, [email, o.status ?? 'active', o.language ?? 'en', o.frequency ?? 'daily'])
}
export async function addReaders(n: number, o: { language?: string } = {}) {
  await sql(`INSERT INTO subscribers (email, status, language, frequency) SELECT 'r' || g || '@example.com', 'active', $2, 'daily' FROM generate_series(1, $1::int) g`, [n, o.language ?? 'en'])
}
export const reader = async (email: string) => (await sql<{ status: string; language: string; frequency: string }>(`SELECT * FROM subscribers WHERE email = $1`, [email]))[0]
export async function setting(key: string, value: string) {
  await sql(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, value])
}

export const BODY = 'The Bank moved a quarter point today, and here is what that does to a loan.\n\n## What changed\n\n' + 'The policy rate went from 2.5% to 2.75%. '.repeat(8) + '\n\n## The takeaway\n\nWatch January 27.'
export const BODY_ZH = '央行今天加息0.25个百分点，下面说说这对贷款意味着什么。\n\n## 发生了什么\n\n' + '政策利率从2.5%上调到2.75%。'.repeat(12) + '\n\n## 总结\n\n留意1月27日。'

/** Autosend on, a previewed draft for the date, ready for the 7 AM job. */
export async function readyIssue(date: string, o: { zh?: boolean; subject?: string; body?: string } = {}) {
  await setting('autosend_enabled', 'true')
  await setting('schedule_frequency', 'daily')
  await setting('from_email', 'brief@example.com')
  await sql(`INSERT INTO drafts (subject, preview_text, body_markdown, language, issue_date, preview_sent_at, written_by) VALUES ($1,'Preview',$2,'en',$3,now(),'ai')`, [o.subject ?? 'Rates went up', o.body ?? BODY, date])
  if (o.zh !== false) await sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date, written_by) VALUES ('加息了',$1,'zh',$2,'ai')`, [BODY_ZH, date])
}
export function at(iso: string) { vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) }) }
export async function runSend() {
  const { GET } = await import('@/app/api/cron/send/route')
  const res = await GET(cronGet('/api/cron/send'))
  await settle()
  return { status: res.status, body: await res.json() }
}

/** Every query fails, as when Neon is unreachable. Undone before the next test. */
export function breakDatabase() {
  const fail = () => { throw new Error('connection refused') }
  ;(globalThis as World).__emailDb = new Proxy({}, { get: () => fail }) as never
}

/** The address of the first link whose path starts with `path`, as a reader would click it. */
export function linkIn(html: string, path: string): URL {
  const found = Array.from(html.matchAll(/href="([^"]+)"/g)).map(m => m[1].replace(/&amp;/g, '&')).find(h => h.startsWith('http') && new URL(h).pathname === path)
  if (!found) throw new Error(`no link to ${path}`)
  return new URL(found)
}
/** Follow a redirect answer. */
export const where = (res: Response) => { const u = new URL(res.headers.get('location')!); return { path: u.pathname, q: u.searchParams } }
/** Render a server page to HTML, with the header and footer left out. */
export async function page(load: () => Promise<{ default: (p: { searchParams: Promise<never> }) => Promise<unknown> }>, query: URLSearchParams | Record<string, string>) {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const Page = (await load()).default
  return renderToStaticMarkup(await Page({ searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(query as never)) as never) }) as never)
}
