// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Archive from '@/components/site/Archive'
import Header from '@/components/site/Header'
import JoinForm from '@/components/site/JoinForm'
import SkyClock from '@/components/site/SkyClock'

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

describe('the answer to a second sign-up', () => {
  it('does not repeat the choices for an address this page has sent before', async () => {
    const user = userEvent.setup(), picked = () => screen.queryByText(/^You picked/)
    render(<JoinForm lang="en" id="j" day={1} />)
    await user.type(screen.getByLabelText(/email/i), 'grace@example.com{Enter}'); await waitFor(() => expect(picked()).toBeTruthy())
    await user.click(screen.getByRole('button', { name: 'Change it' })); await user.click(screen.getByText('Weekly')); await user.click(screen.getByRole('button', { name: /subscribe/i }))
    await waitFor(() => expect(screen.getByText(/a welcome email is on its way/)).toBeTruthy()); expect(picked()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Change it' })); const box = screen.getByLabelText(/email/i); await user.clear(box); await user.type(box, 'hopper@example.com{Enter}')
    await waitFor(() => expect(picked()?.textContent).toMatch(/weekly/)); expect(sent).toEqual(['grace@example.com', 'grace@example.com', 'hopper@example.com'])
  })
})

describe('a press right after typing a likely typo', () => {
  const asked = () => screen.queryByRole('button', { name: 'ada@gmail.com' })
  it.each(['Weekly', '中文版', 'Privacy'])('nothing moves under it until it has landed: %s', async what => {
    render(<JoinForm lang="en" id="j" day={1} />)
    const user = userEvent.setup(), on = screen.getByText(what), seen: [string, boolean][] = [], note = (e: Event) => seen.push([e.type, !!asked()])
    await user.type(screen.getByLabelText(/email/i), 'ada@gmial.com')
    for (const t of ['mousedown', 'mouseup', 'click']) window.addEventListener(t, note, { once: true })
    await user.pointer({ keys: '[MouseLeft>]', target: on }); expect(document.activeElement).not.toBe(screen.getByLabelText(/email/i)); expect(asked()).toBeNull()
    await user.pointer({ keys: '[/MouseLeft]', target: on })
    expect(seen).toEqual([['mousedown', false], ['mouseup', false], ['click', false]]); await waitFor(() => expect(asked()).toBeTruthy())
  })
  it('the question does not come back while the address is being sent', async () => {
    render(<JoinForm lang="en" id="j" day={1} />)
    const user = userEvent.setup(); let answer: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', () => new Promise<Response>(r => { answer = r }))
    await user.type(screen.getByLabelText(/email/i), 'ada@gmial.com{Enter}'); expect(asked()).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /subscribe/i })); expect(asked()).toBeNull()
    answer(Response.json({ success: true })); await waitFor(() => expect(screen.getByText('Check your email.')).toBeTruthy())
  })
})

describe('the answer to a sign-up', () => {
  it.each([['en', /subscribe/i, 'Check your email.', 'Change it'], ['zh', /订阅/, '请查看邮箱。', '改一下']] as const)('says which address was typed, and a wrong one can be changed: %s', async (lang, name, title, change) => {
    render(<JoinForm lang={lang} id="j" day={1} />)
    const user = userEvent.setup(), box = () => document.querySelector<HTMLInputElement>('input[type=email]')
    await user.type(box()!, 'ada@exmaple.org{Enter}'); if (!sent.length) await user.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(screen.getByText(title)).toBeTruthy()); expect(document.querySelector('.join')!.textContent).toContain('ada@exmaple.org')
    await user.click(screen.getByRole('button', { name: change }))
    await waitFor(() => expect(document.activeElement).toBe(box())); expect(box()!.value).toBe('ada@exmaple.org')
  })
})

describe('what a screen reader is told', () => {
  it('the archive clock speaks once', () => {
    const { container } = render(<SkyClock lang="en" />)
    expect(container.querySelector('output, [aria-live], [role=status]')).toBeNull(); expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('7:00 AM')
    expect(container.querySelector('.clock-at')!.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('the language switch on the archive', () => {
  it('keeps the search, the filter and the view', async () => {
    window.history.replaceState(null, '', '/issues?q=nvidia&show=long')
    render(<><Header lang="en" twin="/zh/issues" /><Archive lang="en" entries={[]} /></>)
    const there = () => { const u = new URL(screen.getByRole<HTMLAnchorElement>('link', { name: '中文' }).href); return u.pathname + u.search }
    await waitFor(() => expect(there()).toBe('/zh/issues?q=nvidia&show=long'))
    await userEvent.click(screen.getByRole('radio', { name: 'Wall' })); expect(there()).toBe('/zh/issues?q=nvidia&show=long&view=wall')
    await userEvent.click(screen.getByRole('radio', { name: 'All' })); expect(there()).toBe('/zh/issues?q=nvidia&view=wall')
  })
})
