import { existsSync, readdirSync, statSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { PHOTOS, pick, photoMap, SHELF, type PhotoKey } from '@/lib/photos'
import { ARTICLES } from '@/lib/articles'
import { topicName, topicOf } from '@/lib/topics'

const keys = Object.keys(PHOTOS) as PhotoKey[], issue = (n: number, title: string, lead = '') => ({ slug: `s${n}`, date: `2026-12-${String(n).padStart(2, '0')}`, title, lead })

describe('the photographs', () => {
  it('every one is on disk in both sizes, three by two, and light enough for a phone', async () => {
    expect(readdirSync('public/photos').sort()).toEqual(keys.flatMap(k => [`${k}-s.webp`, `${k}.webp`]).sort())
    for (const k of keys) for (const [f, w, h, most] of [[`${k}.webp`, 1600, 1067, 340_000], [`${k}-s.webp`, 720, 480, 90_000]] as const) {
      const m = await sharp(`public/photos/${f}`).metadata()
      expect([m.width, m.height], f).toEqual([w, h]); expect(statSync(`public/photos/${f}`).size, f).toBeLessThan(most)
    }
  })
  it('every one says what it shows in both languages, and who took it', () => {
    for (const k of keys) {
      const p = PHOTOS[k]
      expect(p.en.length > 5 && /[\u4e00-\u9fff]/.test(p.zh) && p.who.length > 1, k).toBe(true)
      expect(p.page, k).toMatch(p.license === 'Unsplash' ? /^https:\/\/unsplash\.com\/photos\/[\w-]{11}$/ : /^https:\/\/www\.pexels\.com\/photo\/\d+\/$/)
    }
    expect(new Set(keys.map(k => PHOTOS[k].page)).size).toBe(keys.length)
  })
  it('every subject has at least three, and none is left on no shelf', () => {
    for (const [t, shelf] of Object.entries(SHELF)) expect(shelf.length, t).toBeGreaterThanOrEqual(3)
    expect(keys.filter(k => !Object.values(SHELF).some(s => s.includes(k)))).toEqual([])
    expect(existsSync('public/photos')).toBe(true)
  })
  it('every subject has one for a story about either country', () => {
    for (const [t, shelf] of Object.entries(SHELF)) for (const other of ['ca', 'us']) expect(shelf.some(k => !('place' in PHOTOS[k] && PHOTOS[k].place === other)), `${t}, not ${other}`).toBe(true)
    const us = PHOTOS[pick([issue(1, 'The US economy slowed')]).get('s1')!.photo]; expect('place' in us && us.place).not.toBe('ca')
  })
  it('every explainer has one', () => { const m = photoMap([]); for (const a of ARTICLES) expect(m.get(a.slug), a.slug).toBeDefined() })
})

describe('which photograph an issue gets', () => {
  it('a new issue never changes what an older one was given', () => {
    const list = [issue(1, 'Inflation fell to 2.4%'), issue(2, 'Nvidia stops selling China chips'), issue(3, 'The Fed is set to hike'), issue(4, 'Inflation should drop today')]
    const before = pick(list), after = pick([...list, issue(5, 'Inflation is back')])
    for (const i of list) expect(after.get(i.slug)).toEqual(before.get(i.slug))
    expect(new Set([1, 4, 5].map(n => after.get(`s${n}`)!.photo)).size).toBe(3)
  })
  it('a story about one country never opens on the other', () => {
    for (let n = 0; n < 6; n++) {
      const m = pick(Array.from({ length: n + 1 }, (_, i) => issue(i + 1, i === n ? 'The Fed is set to hike' : 'Canada holds its rate')))
      expect('place' in PHOTOS[m.get(`s${n + 1}`)!.photo] && PHOTOS[m.get(`s${n + 1}`)!.photo]).toMatchObject({ place: 'us' })
    }
  })
  it('an Nvidia story opens on Nvidia', () => { for (const x of pick([1, 2, 3, 4].map(n => issue(n, 'Nvidia’s new plan'))).values()) expect(PHOTOS[x.photo].en).toMatch(/Nvidia/) })
})

describe('the subject over a headline', () => {
  it('comes from the headline before the first lines', () => {
    for (const [title, t] of [['Inflation fell to 2.4%, and the core fell with it', 'prices'], ['Canada and the US both hiked. Only one wants more', 'rates'], ['Nvidia stops selling China chips it’s allowed to sell', 'chips'], ['Productivity jumped 4.9%, and workers got less of it', 'work'], ['Macklem flags AI debt, and tells you to keep some cash', 'debt']] as const) expect(topicOf(title), title).toBe(t)
    expect(topicOf('A quiet week')).toBeNull(); expect([topicName(null, 'en'), topicName(null, 'zh')]).toEqual(['Economy', '经济'])
  })
})
