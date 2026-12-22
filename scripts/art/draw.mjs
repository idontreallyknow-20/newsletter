// npm run art: cuts every picture in scenes.mjs again, into public/art.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { block } from './cut.mjs'
import { SCENES } from './scenes.mjs'

const dir = new URL('../../public/art/', import.meta.url)
mkdirSync(dir, { recursive: true })
for (const f of readdirSync(dir)) if (f.endsWith('.svg')) rmSync(new URL(f, dir))
let total = 0
Object.entries(SCENES).forEach(([name, s], i) => {
  for (const part of ['still', 'move']) {
    const b = block(i + (part === 'still' ? 1 : 101))
    s[part](b)
    const svg = b.svg()
    if (!svg.includes('<path')) continue
    writeFileSync(new URL(`${name}-${part}.svg`, dir), svg)
    total += svg.length
    if (process.argv.includes('-v')) console.log(name, part, svg.length)
  }
})
console.log(`${Object.keys(SCENES).length} pictures, ${Math.round(total / 1024)} KB`)
