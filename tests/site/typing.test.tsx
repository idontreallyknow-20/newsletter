// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Archive from '@/components/site/Archive'
import Header from '@/components/site/Header'
import JoinForm from '@/components/site/JoinForm'

const sent: string[] = []
beforeEach(() => {
  sent.length = 0
  window.matchMedia ??= (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('fetch', async (url: string, o?: RequestInit) => { if (url !== '/api/subscribe') return Response.json({ issues: [], words: [] }); sent.push(JSON.parse(String(o!.body)).email); return Response.json({ success: true }) })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

describe('a likely typo is asked about once', () => {
  const start = () => { render(<JoinForm lang="en" id="j" day={1} />); return { user: userEvent.setup(), box: screen.getByLabelText<HTMLInputElement>(/email/i), press: screen.getByRole('button', { name: /subscribe/i }) } }
  it('leaving the box asks, and the next press sends the address as typed', async () => {
    const { user, box, press } = start()
    await user.type(box, 'ada@gmial.com'); await user.click(document.body)
    expect(screen.getByRole('button', { name: 'ada@gmail.com' })).toBeTruthy()
    await user.click(press); await waitFor(() => expect(sent).toEqual(['ada@gmial.com']))
  })
  it('going straight from the box to the button asks first, however the button is pressed', async () => {
    const { user, box, press } = start()
    await user.type(box, 'ada@gmial.com'); await user.click(press)
    expect(sent).toEqual([]); expect(screen.getByRole('button', { name: 'ada@gmail.com' })).toBeTruthy()
    await user.click(press); await waitFor(() => expect(sent).toEqual(['ada@gmial.com']))
  })
  it('Tab shows the question on the way to the button, so Enter there sends', async () => {
    const { user, box } = start()
    await user.type(box, 'ada@gmial.com'); await user.tab(); expect(screen.getByRole('button', { name: 'ada@gmail.com' })).toBeTruthy()
    await user.keyboard('{Enter}'); await waitFor(() => expect(sent).toEqual(['ada@gmial.com']))
  })
  it('a different address is asked about again', async () => {
    const { user, box, press } = start()
    await user.type(box, 'ada@gmial.com'); await user.click(document.body); await user.clear(box); await user.type(box, 'ada@yaho.com{Enter}')
    expect(sent).toEqual([]); await user.click(press); await waitFor(() => expect(sent).toEqual(['ada@yaho.com']))
  })
})

describe('the language switch on the archive', () => {
  it('keeps the search, the filter and the view', async () => {
    window.history.replaceState(null, '', '/issues?q=nvidia&show=long')
    render(<><Header lang="en" twin="/zh/issues" /><Archive lang="en" entries={[]} /></>)
    const there = () => { const u = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: '中文' }).href); return u.pathname + u.search }
    await waitFor(() => expect(there()).toBe('/zh/issues?q=nvidia&show=long'))
    await userEvent.click(screen.getByRole('radio', { name: 'List' })); expect(there()).toBe('/zh/issues?q=nvidia&show=long&view=list')
    await userEvent.click(screen.getByRole('radio', { name: 'All' })); expect(there()).toBe('/zh/issues?q=nvidia&view=list')
  })
})
