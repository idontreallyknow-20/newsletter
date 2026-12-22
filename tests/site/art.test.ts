import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { pieceOf, places, type Piece } from '@/components/site/art/place'
import { SPOTS } from '@/components/site/art/spots'
import { SCENES, type Cover } from '@/lib/covers'

const DIR = 'public/art', keys = [...Object.keys(SCENES) as Cover[], 'street' as const]
const files = keys.flatMap(k => SPOTS[k].flatMap((s, i) => ['', ...(s.go ? ['-go'] : []), ...(s.back ? ['-back'] : [])].map(part => `${k}-${i + 1}${part}.svg`)))

describe('the moments inside an issue', () => {
  it('every scene has three, and the last one stands at the end of the page', () => {
    for (const k of keys) {
      expect(SPOTS[k].length, k).toBe(3)
      expect(SPOTS[k].map(s => s.form === 'end'), k).toEqual([false, false, true])
    }
  })

  it('every drawing is on disk, small, and no drawing is left over', () => {
    for (const f of [...files, 'ground.svg', 'sea.svg']) {
      expect(existsSync(`${DIR}/${f}`), f).toBe(true)
      expect(gzipSync(readFileSync(`${DIR}/${f}`)).length, f).toBeLessThan(8000)
    }
    expect(readdirSync(DIR).filter(f => /-\d(?:-\w+)?\.svg$/.test(f) && keys.some(k => f.startsWith(`${k}-`))).sort()).toEqual([...files].sort())
  })

  it('a drawing says nothing: no words, no gradients, nothing fetched from elsewhere', () => {
    for (const f of files) expect(readFileSync(`${DIR}/${f}`, 'utf8'), f).not.toMatch(/<text|<tspan|<title|Gradient|<image|<script|href="http/)
  })

  it('a drawing that is cut flat on the right goes on past its sheet, for a wide page', async () => {
    for (const k of keys) for (const [i, s] of SPOTS[k].entries()) {
      if (s.form !== 'out' && s.form !== 'tall') continue
      const [w, h] = s.size, { data, info } = await sharp(readFileSync(`${DIR}/${k}-${i + 1}.svg`)).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
      expect([info.width, info.height], k).toEqual([w + (s.more ?? 0), h])
      const cut = Array.from({ length: h }, (_, y) => data[y * info.width + info.width - 1]).filter(a => a > 90).length
      if (s.more) expect(cut, k).toBeGreaterThan(0); else expect(cut, `${k} is cut off`).toBeLessThan(12)
    }
  })

  it('a part that crosses the page says how wide it is, and one that text runs round has an edge', () => {
    for (const k of keys) for (const s of SPOTS[k]) {
      if (s.form === 'band') expect(s.run, k).toBeDefined()
      else if (s.form === 'in') expect(s.edge, k).toBeUndefined() // lines start straight beside it
      else if (s.form !== 'end') expect(s.edge, k).toMatch(/^polygon\(/)
    }
  })
})

const head: Piece = { kind: 'head', size: 24 }, text = (size = 500): Piece => ({ kind: 'text', size }), other: Piece = { kind: 'other', size: 200 }
const long = [text(), head, text(), text(), head, text(), text(), head, text(), text(), head, text()]
const set = (pieces: Piece[], k: (typeof keys)[number]) => [...places(pieces, SPOTS[k])].sort((a, b) => a[0] - b[0])

describe('where a moment stands', () => {
  it('a full issue gets two for every scene, in the order of the story and well apart', () => {
    for (const k of keys) {
      const at = set(long, k)
      expect(at.map(([, n]) => n), k).toEqual([0, 1])
      expect(long.slice(at[0][0], at[1][0]).reduce((n, p) => n + p.size, 0), k).toBeGreaterThan(1000)
    }
  })

  it('a short issue gets one at most, and an empty one none', () => {
    for (const k of keys) {
      expect(set([text(60), head, text(60)], k).length, k).toBeLessThanOrEqual(1)
      expect(set([], k), k).toEqual([])
      expect(set([text()], k), k).toEqual([])
    }
  })

  it('none opens the issue, and none with text round it runs into a list, a table or a chart', () => {
    const mixed = [text(), head, other, text(), head, text(), other, text(), head, text(), text(), head, text()]
    for (const k of keys) for (const pieces of [long, mixed]) for (const [i, n] of set(pieces, k)) {
      expect(i, k).toBeGreaterThan(0)
      if (SPOTS[k][n].form === 'band') { expect(pieces[i].kind, k).toBe('head'); continue }
      expect(pieces[i].kind, k).toBe('text')
      const next = pieces.findIndex((p, j) => j > i && p.kind === 'other')
      expect(pieces.slice(i, next < 0 ? undefined : next).reduce((s, p) => s + p.size, 0), k).toBeGreaterThan(700)
    }
  })

  it('knows words from a list, a table or a chart, and counts Chinese by the room it takes', () => {
    expect(pieceOf('<p>Ten <b>letters</b></p>', false)).toEqual({ kind: 'text', size: 11 })
    expect(pieceOf('<h2>Why</h2>', true).kind).toBe('head')
    for (const html of ['<ul><li>one</li></ul>', '<table><tr><td>1</td></tr></table>', '<p>So:</p><ol><li>one</li></ol>', '<blockquote><p>x</p></blockquote>']) expect(pieceOf(html, false).kind, html).toBe('other')
    expect(pieceOf('<p>英伟达停售</p>', false).size).toBeGreaterThan(11)
  })
})
