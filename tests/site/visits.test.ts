// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { COUNT_VISITS, UNCOUNTED } from '@/lib/visits'

type Win = typeof window & { va?: unknown; vaq?: ArrayLike<unknown>[] }
const w = window as Win
const counter = () => document.querySelector('script[src="/_vercel/insights/script.js"]')
const open = (path: string) => {
  history.replaceState(null, '', path)
  new Function(COUNT_VISITS)()
  return w.vaq![0][1] as (e: { type: string; url: string }) => { url: string } | null
}
beforeEach(() => { delete w.va; delete w.vaq; document.head.innerHTML = '' })

describe('counting visits', () => {
  it('counts a page without what follows the ?', () => {
    const send = open('/issues/rates?email=a%40b.test&token=x')
    expect(counter()).not.toBeNull()
    expect(send({ type: 'pageview', url: location.href })?.url).toBe(`${location.origin}/issues/rates`)
  })
  it.each(UNCOUNTED)('never runs on %s, where the address names a reader', path => {
    const send = open(`${path}?email=a%40b.test&token=x`)
    expect(counter()).toBeNull()
    expect(send({ type: 'pageview', url: location.href })).toBeNull()
    expect(send({ type: 'pageview', url: `${location.origin}${path}/` })).toBeNull()
  })
  it('knows every page that opens from a reader’s own link', () => {
    for (const p of ['confirm', 'preferences', 'unsubscribe', 'unsubscribed']) expect(readFileSync(`app/(en)/${p}/page.tsx`, 'utf8')).toContain('searchParams')
    for (const p of ['subscribe', 'about', 'privacy']) expect(readFileSync(`app/(en)/${p}/page.tsx`, 'utf8')).not.toMatch(/token|email\b.*searchParams/)
  })
})
