// One piece of the street for each page that is a form and little else, cut with
// the same knife as the issues' pictures. The footer under them is their ground.
// npm run art writes them to public/sky.
import { writeFileSync } from 'node:fs'
import { L, N, O, P, W, H, block } from './cut.mjs'

const D = '#5d6a95'
const night = b => { b.rect(-2, -2, W + 4, H + 4, N, 0); b.dots([[0, 0], [W, 0], [W, H], [0, H]], 5, 0.7, 2.3) }
const star = (b, x, y, a = 1.6) => b.poly([[x, y - a], [x + a * 0.5, y], [x, y + a], [x - a * 0.5, y]], P, 0)
/** A house across the way, asleep. */
const far = (b, x, w, h) => { b.poly([[x, H + 2], [x, H - h], [x + w * 0.3, H - h - w * 0.3], [x + w, H - h], [x + w, H + 2]], N); b.rect(x + w * 0.62, H - h - w * 0.32, 3.4, 16, N) }
const siding = (b, x0, x1, y0, y1) => { for (let y = y0, i = 0; y < y1; y += 7, i++) for (const [a, z] of i % 2 ? [[0.03, 0.3], [0.38, 0.97]] : [[0.02, 0.58], [0.68, 0.94]]) b.gouge(x0 + (x1 - x0) * a, y, x0 + (x1 - x0) * z, y, 0.32, D) }
const cat = (b, x, y, k) => b.at(x, y, k, q => {
  const tail = '-4,-1 -8,2.4 -7.4,7.6 -4,10.6', body = '-6,0! -6.7,-6 -3.4,-11.6 1,-13.5 4.4,-10.6 5.5,-5 5.6,0!', head = [[-2.2, -15.5], [-2.4, -21.6], [0.6, -19.2], [3.6, -19.2], [6.6, -21.6], [6.4, -15.5], [4.4, -12.4], [-0.2, -12.4]]
  q.line(tail, 4, N); q.line(tail, 2.4, P); q.line(body, 1.5, N); q.soft(body, P)
  for (const [a, w] of [[-9, 3.8], [-6.4, 4.2], [-3.8, 4.4]]) q.gouge(-5.9 - (a + 9) * 0.12, a, -5.9 + w, a + 0.7, 0.55, N)
  q.gouge(2.4, 0, 2.1, -5, 0.35, N)
  q.line([...head, head[0]], 1.5, N, false); q.poly(head, P, 0.12)
  for (const s of [0.8, 3.2]) q.gouge(s, -19, s + 0.1, -16.9, 0.4, N)
  for (const s of [0.1, 4]) q.oval(s, -15.6, 0.85, 0.95, N)
  q.oval(2.1, -13.9, 0.65, 0.55, O)
})

/** The door, the mat, and the paper that has just been left on it. */
function door(b) {
  night(b); for (const [x, y] of [[16, 20], [40, 44], [66, 14], [222, 30]]) star(b, x, y)
  far(b, -8, 46, 58); far(b, 34, 40, 44)
  b.rect(82, 22, 126, 142, N); b.poly([[74, 24], [92, 6], [198, 6], [216, 24]], N); b.line([[74, 25], [216, 25]], 1.6, P, false); b.line([[92, 6.5], [198, 6.5]], 1, P, false)
  siding(b, 86, 117, 36, 138); siding(b, 175, 206, 36, 138)
  b.rect(118, 36, 56, 104, P); b.rect(122, 40, 48, 100, O)
  b.holed([[127, 46], [165, 46], [165, 78], [127, 78]], [], N); b.rect(129, 48, 16, 28, L); b.rect(147, 48, 16, 28, L)
  for (const x of [127, 148]) b.holed([[x, 100], [x + 17, 100], [x + 17, 132], [x, 132]], [[[x + 1.6, 101.6], [x + 15.4, 101.6], [x + 15.4, 130.4], [x + 1.6, 130.4]]], N)
  b.rect(135, 85, 22, 6.4, N); b.rect(136.6, 87.4, 18.8, 1.4, P, 0.15); b.oval(165.4, 90, 2, 2, L)
  // the lamp beside it, and what it lights
  b.rect(182, 52, 9, 13, L); b.poly([[180, 52], [193, 52], [186.5, 46]], P); b.rect(180.6, 65, 11.8, 1.8, P)
  b.dots([[180, 68], [193, 68], [206, 138], [167, 138]], 4.4, 1.9, 0.5, L)
  for (let i = 0; i < 2; i++) b.rect(106 - i * 10, 140 + i * 9, 80 + i * 20, 2.6, P)
  b.rect(118, 144.6, 56, 2, D)
  b.at(137, 135.6, 1, q => { q.rect(-15, -4.4, 30, 8.4, P); q.rect(-3.4, -4.4, 5.4, 8.4, O); q.gouge(-13, -1.6, -5, -1.6, 0.5, N); q.gouge(4, -1.6, 13, -1.6, 0.5, N); q.oval(14.6, -0.2, 2.2, 4.1, P); q.oval(14.6, -0.2, 0.9, 2, N) }, { turn: -5 })
}

/** The box at the gate, with the flag up. What goes in it is up to the reader. */
function box(b) {
  night(b); for (const [x, y] of [[24, 24], [96, 16], [206, 22], [222, 62], [60, 52]]) star(b, x, y)
  far(b, -6, 52, 66); far(b, 54, 40, 50); far(b, 186, 60, 62); b.rect(12, 108, 7, 9, L); b.rect(22, 108, 7, 9, L)
  for (let x = -4; x < W; x += 17) b.poly([[x, H + 2], [x, 126], [x + 5, 119], [x + 10, 126], [x + 10, H + 2]], P)
  b.rect(-2, 131, W + 4, 3.4, P); b.rect(-2, 149, W + 4, 3.4, P)
  b.rect(127, 92, 12, 72, N); b.rect(129, 92, 8, 72, P); b.gouge(133, 98, 133.4, 158, 0.8, N)
  // seen from its open end: the tunnel, the door hanging down, two papers in it
  b.poly([[88, 96], [88, 62], [93, 49], [105, 43], [169, 43], [181, 50], [185, 62], [185, 96]], N)
  b.soft('106,94! 106,62 110,51 121,46! 168,46! 177,51 182,62 182,94!', O)
  for (const x of [130, 152, 172]) b.gouge(x, 48.5, x + 3, 91, 0.7, N)
  b.soft('91,94! 91,62 97,50 106,46 115,50 121,62 121,94!', P); b.soft('94.4,94! 94.4,63 99,53.6 106,50 113,53.6 117.6,63 117.6,94!', N)
  b.poly([[91, 94], [121, 94], [116, 108], [86, 108]], P); b.gouge(91, 104.6, 114, 104.6, 0.5, N)
  b.at(107, 88, 1, q => { q.rect(-19, -4, 28, 8, P); q.rect(-10, -4, 4.4, 8, O); q.oval(-19, 0, 2.2, 4, P); q.oval(-19, 0, 0.9, 1.9, N) }, { turn: 4 })
  b.at(106, 77, 1, q => { q.rect(-15, -3.8, 24, 7.6, P); q.rect(-7, -3.8, 4.4, 7.6, L); q.oval(-15, 0, 2, 3.8, P); q.oval(-15, 0, 0.8, 1.7, N) }, { turn: -5 })
  b.rect(157, 24, 3.4, 42, P); b.poly([[160, 24], [176, 24], [176, 36], [160, 36]], L); b.oval(158.6, 66, 2.6, 2.6, P)
}

/** The writer's window with the cat on the sill. `lit` is false once somebody has left: the lamp is off and the cat is still there. */
function sill(b, lit) {
  night(b); for (const [x, y] of [[14, 26], [30, 60], [224, 22], [210, 48]]) star(b, x, y)
  far(b, -10, 44, 52); far(b, 206, 44, 60)
  b.poly([[34, H + 2], [34, 34], [24, 34], [122, -34], [218, 34], [208, 34], [208, H + 2]], N)
  b.line([[24, 34.6], [72, 1]], 1.6, P, false); b.line([[218, 34.6], [170, 1]], 1.6, P, false); b.line([[34, 36], [34, H + 2]], 0.9, D, false); b.line([[208, 36], [208, H + 2]], 0.9, D, false)
  siding(b, 38, 72, 42, 156); siding(b, 172, 204, 42, 156); siding(b, 78, 166, 10, 18)
  b.rect(74, 24, 96, 100, lit ? P : D); b.rect(78, 28, 88, 92, lit ? L : N)
  // the desk inside: a lamp, a cup, the page that is being written
  const ink = lit ? N : D
  if (lit) { b.poly([[128, 86], [134, 72], [147, 72], [153, 86]], N); b.rect(139, 86, 3, 22, N); b.rect(132, 107, 17, 3, N) }
  else { b.line([[128, 86], [134, 72], [147, 72], [153, 86], [128, 86]], 0.8, D, false); b.line([[140.6, 86], [140.6, 108]], 0.8, D, false) }
  b.rect(78, 109, 88, 1.8, ink)
  b.rect(120, 28, 3.6, 92, lit ? P : D); b.rect(78, 58, 88, 3, lit ? P : D)
  if (lit) b.dots([[79, 29], [119, 29], [119, 57], [79, 57]], 4.4, 1.7, 0.4, P)
  b.rect(68, 120, 108, 6, P); b.rect(72, 126, 100, 1.8, N)
  cat(b, 98, 120.4, 3.1)
  if (lit) b.dots([[72, 129], [172, 129], [186, H], [58, H]], 4.6, 2.2, 0.8, L)
  else siding(b, 78, 168, 134, 158)
}

let total = 0
for (const [name, seed, draw] of [['door', 401, door], ['box', 402, box], ['sill', 403, b => sill(b, true)], ['sill-out', 403, b => sill(b, false)]]) {
  const b = block(seed); draw(b)
  const svg = b.svg(); total += svg.length
  writeFileSync(new URL(`../../public/sky/${name}.svg`, import.meta.url), svg)
}
console.log(`4 pages, ${Math.round(total / 1024)} KB`)
