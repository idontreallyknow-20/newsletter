// One way to talk to the dashboard's API: JSON in, JSON out, and an error you can show.
export class AskError extends Error {
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown>) { super(message) }
}

export async function ask<T = Record<string, unknown>>(url: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { method, cache: 'no-store', ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  } catch { throw new AskError('No connection. Check your internet and try again.', 0, {}) }
  if (res.status === 401) { window.location.assign(`/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`); throw new AskError('Signed out', 401, {}) }
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) throw new AskError(typeof data?.error === 'string' ? data.error : 'That didn’t work. Try again.', res.status, data ?? {})
  return data as T
}

/** It may have been done all the same: no answer came back, or only an error. What the server says now is what counts. */
export const unsure = (err: unknown) => err instanceof AskError && (err.status === 0 || err.status >= 500)
export const LOST = 'The answer got lost on the way, but it was done.'

export const why = (err: unknown) => (err instanceof Error && err.message) || 'That didn’t work. Try again.'

export const stamp = (iso: string | Date) => new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/\s?([ap])\.?m\.?/i, (_, a: string) => ` ${a.toUpperCase()}M`)
export const longDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
export const readers = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'reader' : 'readers'}`

export interface Outcome { sent: number; alreadySent?: boolean; errors: number; missed?: number; unknown?: number }
/** What a press of Send now did. */
export const outcome = ({ sent, missed, unknown }: Outcome) => missed || unknown ? [`${readers(sent)} ${sent === 1 ? 'has' : 'have'} it.`, missed ? `${readers(missed)} missed it.` : '', unknown ? `No answer came back about ${readers(unknown)}, so they may have it.` : ''].filter(Boolean).join(' ') : `Sent to ${readers(sent)}.`
