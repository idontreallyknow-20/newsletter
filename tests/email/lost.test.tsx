// @vitest-environment jsdom
// What the dashboard shows after a save whose answer never came: what the server has, never what the page had.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Say from '@/components/admin/Say'
import Schedule from '@/components/admin/Schedule'
import Settings from '@/components/admin/Settings'

/** The server: one map of settings, and what happens to the next save. */
let kept: Record<string, string>, posts: Record<string, string>[], next: 'fine' | 'lost' | 'refused' | 'down'
beforeEach(() => {
  kept = { schedule_frequency: 'daily', autosend_enabled: 'true', schedule_day: '1', ai_drafts: 'true', from_email: 'old@example.com', mailing_address: '' }; posts = []; next = 'fine'
  window.matchMedia ??= (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('fetch', async (_url: string, o?: RequestInit) => {
    if (o?.method !== 'POST') { if (next === 'down') throw new TypeError('offline'); return Response.json({ ...kept, nextSend: 'Tomorrow', stoppedToday: false, issueDate: '2026-07-15' }) }
    const body = JSON.parse(String(o.body)); posts.push(body)
    if (next === 'refused') return Response.json({ error: 'Failed to save schedule' }, { status: 500 })
    Object.assign(kept, body, body.from_email && { from_email: body.from_email.toLowerCase() }) // as the real one keeps it
    if (next !== 'fine') throw new TypeError('socket hang up')
    return Response.json({ success: true })
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('6. Schedule', () => {
  const start = async () => { render(<><Schedule /><Say /></>); return screen.findByRole<HTMLInputElement>('switch', { name: 'On' }) }
  it('the switch was set and the answer got lost: it shows off, and says it was done', async () => {
    const sending = await start(); next = 'lost'; await userEvent.click(sending)
    await screen.findByText(/lost on the way, but it was done/); expect(screen.getByRole<HTMLInputElement>('switch', { name: 'Off' }).checked).toBe(false); expect(kept.autosend_enabled).toBe('false')
  })
  it('it wasn’t set: it shows on, and says so', async () => {
    const sending = await start(); next = 'refused'; await userEvent.click(sending)
    await screen.findByText(/^Not saved/); expect(screen.getByRole<HTMLInputElement>('switch', { name: 'On' }).checked).toBe(true)
  })
  it('nobody can tell: no switch at all', async () => {
    const sending = await start(); next = 'down'; await userEvent.click(sending)
    await screen.findByText(/can’t tell/); expect(screen.queryAllByRole('switch')).toEqual([]); expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('3. Settings', () => {
  const start = async () => { render(<><Settings /><Say /></>); return screen.findByLabelText<HTMLInputElement>('From address') }
  const press = () => userEvent.click(screen.getByRole('button', { name: /Save settings/ }))
  it('an old tab saves only what was changed in it, and then shows what is set', async () => {
    const from = await start(); kept.from_email = 'fixed@example.com' // in another tab
    await userEvent.type(screen.getByLabelText('Mailing address'), 'PO Box 9'); await press()
    await waitFor(() => expect(from.value).toBe('fixed@example.com')); expect(posts).toEqual([{ mailing_address: 'PO Box 9' }]); expect(kept.from_email).toBe('fixed@example.com')
  })
  it('the answer got lost: it says it was done', async () => {
    const from = await start(); next = 'lost'; await userEvent.clear(from); await userEvent.type(from, 'New@Example.com'); await press()
    await screen.findByText(/lost on the way, but it was done/); await waitFor(() => expect(from.value).toBe('new@example.com'))
  })
  it('it wasn’t saved: what was typed stays, and so does the button’s job', async () => {
    const from = await start(); next = 'refused'; await userEvent.clear(from); await userEvent.type(from, 'new@example.com'); await press()
    await screen.findByText(/^Not saved/); expect(from.value).toBe('new@example.com'); next = 'fine'; await press(); await waitFor(() => expect(kept.from_email).toBe('new@example.com'))
  })
})
