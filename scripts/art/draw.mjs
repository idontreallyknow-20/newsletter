// npm run art: cuts every picture in scenes.mjs again, into public/art.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { block } from './cut.mjs'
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
await import('./doorstep.mjs')
await import('./pages.mjs')
