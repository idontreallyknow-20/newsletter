// @vitest-environment jsdom
// What Write, Sent and Readers offer: a fix for the site, a missed day that can be sent, no link to a page that isn't there, and who a file makes weekly.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Readers from '@/components/admin/Readers'
import Say from '@/components/admin/Say'
import Sent from '@/components/admin/Sent'
import Write from '@/components/admin/Write'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, replace() {}, refresh() {} }), usePathname: () => '/compose/en', useSearchParams: () => new URLSearchParams() }))

const DAY = '2026-07-14', TODAY = '2026-07-15'
let answers: Record<string, unknown>, posts: { url: string; body: Record<string, unknown> }[]
beforeEach(() => {
  answers = { '/api/drafts': [], '/api/send': { readers: 9 }, '/api/deliveries': { id: 1, status: 'sent', counts: { queued: 0, sending: 0, sent: 0, failed: 0, skipped: 0, unknown: 0, refused: 0, asking: 0 }, missed: [] }, '/api/subscribers': { subscribers: [], total: 0, limit: 50, offset: 0, byStatus: {} } }; posts = []; localStorage.clear()
  window.matchMedia ??= (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
  vi.stubGlobal('fetch', async (url: string, o?: RequestInit) => {
    if (o?.method === 'POST') posts.push({ url, body: JSON.parse(String(o.body)) })
    const found = Object.keys(answers).filter(k => url.startsWith(k)).sort((a, b) => b.length - a.length)[0]
    return found ? Response.json(answers[found]) : Response.json({ error: 'Not here' }, { status: 404 })
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const text = { subject: 'The bank holds', previewText: 'No change', bodyMarkdown: 'The rate stays.', writtenBy: 'owner' }
const draft = { ...text, id: 4, language: 'en', issueDate: DAY, updatedAt: `${DAY}T12:00:00.000Z`, editedAt: `${DAY}T12:00:00.000Z`, previewSentAt: null, skippedAt: null, usedAt: null, sentId: null, madeFor: null }
const day = (more: object) => ({ blocker: null, ai: true, englishBy: 'owner', mail: { newsletterName: 'Daily Brief', mailingAddress: '', replies: true, siteUrl: 'http://localhost' }, date: DAY, draft, days: ['2026-07-16'], today: TODAY, runsLeft: false, auto: true, sent: null, site: null, before: null, english: true, chinese: 'none', ...more })
const open = async (more: object) => { answers['/api/drafts/day'] = day(more); render(<><Write language="en" date={DAY} /><Say /></>); await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toBe('The bank holds')) }
const button = (name: string) => screen.queryByRole<HTMLButtonElement>('button', { name: new RegExp(`^${name}`) })

it('3. a day that went out: the change goes to the site, and nowhere else', async () => {
  await open({ sent: { subject: 'The bank holds', sentAt: `${DAY}T11:00:00.000Z`, readers: 9, status: 'sent', writtenBy: 'owner' }, site: { ...text, at: null } })
  expect(button('Send now')).toBeNull(); expect(button('Fix it on the site')!.disabled).toBe(true); expect(screen.getByText(/Nobody gets mail/)).toBeTruthy()
  await userEvent.type(screen.getByLabelText('Subject'), ' again'); answers['/api/history/fix'] = { success: true, site: { ...text, subject: 'The bank holds again', at: 'x' } }
  await userEvent.click(button('Fix it on the site')!); await waitFor(() => expect(posts).toHaveLength(1))
  expect(posts[0]).toMatchObject({ url: '/api/history/fix', body: { issueDate: DAY, language: 'en', subject: 'The bank holds again', base: null } })
})

it('5. a missed day has its day and Send now, both in sight', async () => {
  await open({})
  const when = screen.getByLabelText<HTMLSelectElement>('Goes out'); expect(when.value).toBe(DAY); expect(when.closest('[data-open]')).toBeTruthy()
  expect(button('Send now')!.disabled).toBe(false)
})

it('9. only an issue on the site has a link to it', async () => {
  const row = { ...text, bodyHtml: '', issueDate: DAY, sentAt: `${DAY}T11:00:00.000Z`, recipientCount: 0, slug: 'the-bank-holds' }
  answers['/api/history'] = { emails: [{ ...row, id: 1, subject: 'It broke', status: 'failed' }, { ...row, id: 2, subject: 'It went', status: 'sent', recipientCount: 9 }], total: 2, mail: {} }
  render(<Sent />); await userEvent.click(await screen.findByRole('button', { name: /It broke/ })); expect(screen.queryByText('See it on the site')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /It went/, hidden: true })); expect(screen.getByText('See it on the site')).toBeTruthy()
})

it('1, 10. the check names the columns with their words, and says that everybody comes in as weekly', async () => {
  answers['/api/subscribers/import'] = { mail: 2, off: 0, here: 0, invalid: 0, erased: 0 }
  const { container } = render(<><Readers /><Say /></>), pick = await waitFor(() => { const i = container.querySelector<HTMLInputElement>('input[type=file]'); expect(i).toBeTruthy(); return i! })
  await userEvent.upload(pick, new File(['email,standing,frequency\na@example.com,here,weekly\nb@example.com,quit,weekly\n'], 'list.csv', { type: 'text/csv' }))
  await screen.findByText(/Everyone comes in as a weekly reader/); expect(container.querySelector('.check-cols')!.textContent).toBe('standing: here, quit')
})

it('a day some may have, though nobody is known to: Write says so first, and a save leads to the site', async () => {
  const sent = { subject: 'The bank holds', sentAt: `${TODAY}T11:05:00.000Z`, readers: 0, maybe: 5, status: 'failed', writtenBy: 'owner' }
  await open({ sent, site: { ...text, at: null } })
  expect(screen.getByText(/5 readers may have this issue already.*gets the same text/)).toBeTruthy(); expect(screen.queryByText(/On the site/)).toBeNull()
  await userEvent.type(screen.getByLabelText('Subject'), ' again'); const real = globalThis.fetch
  vi.stubGlobal('fetch', async (url: string, o?: RequestInit) => url === '/api/drafts' && o?.method === 'POST' ? Response.json({ code: 'day_sent', error: 'x', next: '2026-07-16' }, { status: 409 }) : real(url, o))
  await userEvent.click(button('Save')!); await screen.findByText(/5 readers may have it already, so a change can’t reach their mail/)
  answers['/api/history/fix'] = { success: true }; await userEvent.click(screen.getAllByRole('button', { name: 'Fix it on the site', hidden: true }).at(-1)!)
  await screen.findByText(/^Kept for the site/); expect(posts.map(p => p.url)).toEqual(['/api/history/fix'])
})

it('an issue that went out while the page was open: the refused save offers the site', async () => {
  await open({}); await userEvent.type(screen.getByLabelText('Subject'), ' again'); const real = globalThis.fetch
  vi.stubGlobal('fetch', async (url: string, o?: RequestInit) => url === '/api/drafts' && o?.method === 'POST' ? Response.json({ code: 'day_sent', error: 'x', next: null }, { status: 409 }) : real(url, o))
  answers['/api/drafts/day'] = day({ sent: { subject: 'The bank holds', sentAt: `${DAY}T11:05:00.000Z`, readers: 9, maybe: 0, status: 'sent', writtenBy: 'owner' }, site: { ...text, at: null } })
  await userEvent.click(button('Save')!); await screen.findByText('That day’s issue is out'); expect(screen.getAllByRole('button', { name: 'Fix it on the site', hidden: true })).toHaveLength(2)
  expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toBe('The bank holds again')
})

it('a refused address is marked, and a column of a few dates is asked about before anything is imported', async () => {
  answers['/api/subscribers'] = { subscribers: [{ id: 1, name: null, email: 'a@exmaple.com', status: 'active', language: 'en', frequency: 'daily', createdAt: `${DAY}T12:00:00Z`, consentAt: null, consentSource: null, confirmedAt: null, refusedAt: `${DAY}T11:05:00.000Z` }], total: 1, byStatus: { active: 1 } }
  answers['/api/subscribers/import'] = { mail: 3, off: 0, here: 0, invalid: 0 }
  const { container } = render(<><Readers /><Say /></>); await screen.findByText(/^Refused, last tried Jul 14, 7:05 AM$/); expect(screen.getByText(/unsubscribe it here and add the right one/)).toBeTruthy()
  await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File(['email,Last day,frequency\na@example.com,2025-03-02,daily\nb@example.com,,daily\nc@example.com,,daily\n'], 'list.csv', { type: 'text/csv' }))
  await screen.findByText(/has a date for 1 person. Is that when they left/); expect(button('Answer that first')!.disabled).toBe(true)
  await userEvent.click(button('Yes, they left')!); await waitFor(() => expect(button('Import 3 people')!.disabled).toBe(false))
  expect((posts.at(-1)!.body.rows as { status: string }[]).map(r => r.status)).toEqual(['unsubscribed', 'active', 'active'])
})
