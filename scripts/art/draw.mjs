// npm run art: cuts every picture in scenes.mjs again, into public/art.
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { N, block } from './cut.mjs'
import sharp from 'sharp'
import { MOMENTS } from './moments.mjs'
import { SCENES } from './scenes.mjs'

const dir = new URL('../../public/art/', import.meta.url)
mkdirSync(dir, { recursive: true })
for (const f of readdirSync(dir)) if (f.endsWith('.svg')) rmSync(new URL(f, dir))
let total = 0
const made = {}, hash = createHash('sha1')
Object.entries(SCENES).forEach(([name, s], i) => {
  for (const part of ['still', 'move']) {
    const b = block(i + (part === 'still' ? 1 : 101))
    s[part](b)
    const svg = b.svg()
    if (!svg.includes('<path')) continue
    writeFileSync(new URL(`${name}-${part}.svg`, dir), svg)
    total += svg.length
    hash.update(svg); (made[name] ??= []).push(part)
    if (process.argv.includes('-v')) console.log(name, part, svg.length)
  }
})
// Which files there are, and a stamp that changes when a drawing does, so browsers can keep them for good.
writeFileSync(new URL('../../components/site/art/print.ts', import.meta.url), `// Written by npm run art.
import type { Cover } from '@/lib/covers'

export const PRINT: Record<Cover, readonly ('still' | 'move')[]> & { at: string } = {
  at: '${hash.digest('hex').slice(0, 8)}',
${Object.entries(made).map(([n, p]) => `  ${n}: [${p.map(x => `'${x}'`).join(', ')}],`).join('\n')}
}
`)
console.log(`${Object.keys(SCENES).length} pictures, ${Math.round(total / 1024)} KB`)

// The moments further down the page. Text is set round the ones it stands
// beside, so their edge is read off the print itself.
const stamp = createHash('sha1'), lines = []
const mask = async (svg, w, h) => { const { data, info } = await sharp(Buffer.from(svg)).resize(w, h).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true }); return (x, y) => x >= 0 && x < info.width && y >= 0 && y < info.height && data[y * info.width + x] > 90 }
const edge = async (m, still, move) => {
  const [w, h] = m.size, on = await mask(still, w, h), go = move && await mask(move, w, h), left = m.form === 'in', rows = [], [f, t] = [m.from ?? [0, 0], m.to ?? [0, 0]], way = [[0, 0], ...Array.from({ length: 25 }, (_, i) => [0, 1].map(k => f[k] + (t[k] - f[k]) * i / 24))]
  for (let y = 0; y < h; y++) {
    let x = 0; const at = k => (left ? w - 1 - k : k), moves = way.map(([a, b]) => [a * w / 100, b * h / 100].map(Math.round))
    while (x < w && !on(at(x), y) && !(go && (!m.behind || m.clip) && !m.fades && moves.some(([a, b]) => go(at(x) - a, y - b)))) x++
    rows.push(x)
  }
  // one step for every fourteenth of the height, as wide as the widest thing on it
  const n = 14, step = Array.from({ length: n }, (_, i) => Math.min(...rows.slice(Math.floor(i * h / n), Math.ceil((i + 1) * h / n)))), pc = (x, y) => `${Math.round((left ? w - x : x) / w * 100)}% ${Math.round(y / n * 100)}%`
  const pts = [pc(w, 0), ...step.flatMap((x, i) => [pc(x, i), pc(x, i + 1)]), pc(w, n)]
  return `polygon(${pts.filter((p, i) => p !== pts[i - 1] && !(i && pts[i + 1] && [pts[i - 1], p, pts[i + 1]].every(q => q.split(' ')[0] === p.split(' ')[0]))).join(', ')})`
}
let weight = 0
// what the ones that cross the page walk on: a cut line that repeats
const line = block(7); line.poly([[-9, 1.2], [489, 1.2], [489, 3.2], [-9, 3.2]], N, 0.35); for (let i = 0; i < 13; i++) line.gouge(18 + i * 36 + line.j(9), 6 + (i % 2) * 2.6, 34 + i * 36 + line.j(9), 6 + (i % 2) * 2.6, 0.7, N)
writeFileSync(new URL('ground.svg', dir), line.svg({ w: 480, h: 11, night: true }))
const sea = block(8), crest = Array.from({ length: 41 }, (_, i) => [i * 12, i % 2 ? 0.6 : 3.4]); sea.soft([...crest, [480, 13], [0, 13]].map(([x, y], i) => `${x},${y}${i > 39 ? '!' : ''}`).join(' '), N); for (let i = 0; i < 15; i++) sea.gouge(10 + i * 31 + sea.j(6), 6.4 + (i % 2) * 3, 24 + i * 31 + sea.j(6), 6.4 + (i % 2) * 3, 1.2)
writeFileSync(new URL('sea.svg', dir), sea.svg({ w: 480, h: 11, night: true }))
for (const [scene, list] of Object.entries(MOMENTS)) {
  const out = []
  for (const [i, m] of list.entries()) {
    const at = `${scene}-${i + 1}`, base = 1000 + Object.keys(MOMENTS).indexOf(scene) * 10 + i, cut = (part, [pw, ph], seed) => { const b = block(seed); m[part](b); return b.svg({ w: pw, h: ph, night: true }) }
    const still = cut('still', m.size, base), move = m.move && cut('move', m.run ?? m.size, base + 500), back = m.back && cut('back', m.size, base + 700)
    for (const [name, svg] of [[at, still], [`${at}-go`, move], [`${at}-back`, back]]) if (svg) { writeFileSync(new URL(`${name}.svg`, dir), svg); stamp.update(svg); const z = gzipSync(svg).length; weight += z; if (z > 8000 || process.argv.includes('-v')) console.log(name, svg.length, z) }
    const rest = Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v !== 'function'))
    out.push(`    ${JSON.stringify({ ...rest, go: Boolean(move), ...(back && { back: true }), ...(['out', 'in', 'tall'].includes(m.form) && { edge: await edge(m, still, move) }) })},`)
  }
  lines.push(`  ${scene}: [\n${out.join('\n')}\n  ],`)
}
writeFileSync(new URL('../../components/site/art/spots.ts', import.meta.url), `// Written by npm run art.
import type { Cover } from '@/lib/covers'

export interface Spot { form: 'out' | 'in' | 'tall' | 'band' | 'end'; size: number[]; go: boolean; back?: boolean; run?: number[]; side?: string; ground?: string; from?: number[]; to?: number[]; around?: number[]; clip?: number[]; over?: boolean; behind?: boolean; fades?: boolean; edge?: string }
export const STAMP = '${stamp.digest('hex').slice(0, 8)}'
/** "street" is for an issue without a picture. */
export const SPOTS: Record<Cover | 'street', readonly Spot[]> = {
${lines.join('\n')}
}
`)
console.log(`${lines.length * 3} moments, ${Math.round(weight / 1024)} KB sent`)
await import('./doorstep.mjs')
await import('./pages.mjs')
