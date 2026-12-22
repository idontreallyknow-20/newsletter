// The sunrise as a picture, for whoever's machine can't print it live. It is
// the live print itself, photographed without its words, so it needs the site
// running (npm run local) and Playwright:
//   node scripts/art/dawn.mjs http://localhost:3000
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const { chromium } = createRequire(import.meta.url)('playwright')
const site = process.argv[2] ?? 'http://localhost:3000'
const SHAPES = { wide: [992, 620, 1.4], low: [1305, 620, 1.226], tall: [360, 780, 1.654] } // width, height, scale: taken small and enlarged, for fewer dots and a lighter file
// The four inks and what lies halfway between two of them, for the edges.
const INKS = [[230, 232, 228], [16, 26, 56], [240, 67, 30], [255, 207, 112], [123, 129, 142], [235, 150, 129], [128, 46, 43]]
const BARE = '.head, .mark, .sun-title, .sun-form, .sun-clock, .sun-says, nextjs-portal { visibility: hidden !important; } .sun-skip { position: absolute !important; left: -4000px; }'

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const [name, [width, height, deviceScaleFactor]] of Object.entries(SHAPES)) {
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce' })
  await p.goto(site)
  await p.waitForSelector('.sun[data-held]')
  await p.addStyleTag({ content: `.sun-ground { height: ${await p.evaluate(() => document.querySelector('.sun-ground').offsetHeight)}px; } ${BARE}` })
  await p.setViewportSize({ width, height: height + 1 }); await p.waitForTimeout(500); await p.setViewportSize({ width, height }) // print it again, with the sheet out of the way
  await p.waitForTimeout(1500)
  const { data: d, info } = await sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let k = 0; k < d.length; k += 3) {
    const far = q => (q[0] - d[k]) ** 2 + (q[1] - d[k + 1]) ** 2 + (q[2] - d[k + 2]) ** 2
    d.set(INKS.reduce((a, b) => (far(b) < far(a) ? b : a)), k)
  }
  const file = fileURLToPath(new URL(`../../public/sky/dawn-${name}.webp`, import.meta.url))
  const { size } = await sharp(d, { raw: info }).webp({ lossless: true, effort: 6, quality: 100 }).toFile(file)
  console.log(name, info.width, info.height, Math.round(size / 1024), 'KB')
  await p.close()
}
await b.close()
