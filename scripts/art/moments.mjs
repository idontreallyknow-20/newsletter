import { K, L, N, O, P } from './cut.mjs'
import { climbing, lamp, paper, pigeon, pushing, reading, running, sitting, waiting, walking } from './people.mjs'

// What happens further down the page: the character of each opening picture
// comes back between the sections, and at the end sits down with the paper.
// `size` is the sheet it is drawn on. `out` hangs off the right of the column
// with the words set round it, `in` off the left with the words in a straight column, `tall` runs down the margin,
// `band` crosses the page and `end` stands on the line over the next issue.
// `move` is the loose part, from one place (percent of the sheet, then degrees)
// to another; where it is drawn is where it rests. `more` is how much further
// the sheet goes on to the right, for a drawing that runs off the page: a wide
// window shows more of it.

const slab = (b, x, y, w, h = 8) => { b.rect(x, y, w, h, N, 0.8); b.comb(x + 5, y + 2.4, x + w - 12, y + 2.4, Math.round(w / 17), 9, 0.4, 1.1) }
const bag = (b, x, y, k = 1, c = O) => b.at(x, y, k, q => { q.rect(-11, -17, 22, 17, c); q.line('-5,-17 0,-22.4 5,-17', 1.8, c); q.gouge(-8, -11, 8, -11, 1.3, c === O ? N : P) })
/** A row of roofs, as on the street. `lit` says which windows are on. */
const roofs = (b, x, y, n, lit = [], k = 1) => b.at(x, y, k, q => { for (let i = 0, u = 0; i < n; i++) { const w = 26 + (i * 7) % 11, h = 17 + (i * 5) % 9; q.poly([[u, 0.6], [u, -h], [u - 1.6, -h], [u + w * (i % 2 ? 0.34 : 0.62), -h - 13], [u + w + 1.6, -h], [u + w, 0.6]], N, 0.4); q.rect(u + w * (i % 2 ? 0.7 : 0.16), -h - 12, 4, 11, N); const on = lit.includes(i); q.rect(u + w * 0.24, -h + 4, 5.6, 7, on ? L : P, 0.2); q.rect(u + w * 0.6, -h + 4, 5.6, 7, on && i % 2 ? L : P, 0.2); u += w + (i % 3 === 1 ? 9 : 1.4) } })
const cloud = (b, x, y, k, c = P) => b.at(x, y, k, q => q.soft('-20,5! -19,-1 -12,-3 -9,-9 0,-11 7,-6 12,-6 18,-2 20,5!', c))
const portcullis = (b, x, y, w, h, n, c) => { for (let i = 0; i < n; i++) { const u = x + w * (i + 0.5) / n; b.poly([[u - 1.7, y], [u + 1.7, y], [u + 1.7, y + h - 6], [u, y + h], [u - 1.7, y + h - 6]], c, 0.25) } for (let v = y + 5; v < y + h - 9; v += 13) b.rect(x - 2, v, w + 4, 2.8, c, 0.25) }
/** What holds air on the balloon, hung from its crown at 0,0 and 78 high. */
const envelope = (b, wide = 45) => {
  const edge = t => [wide * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.62) ** 0.8) * (t > 0.62 ? 1 - (t - 0.62) * 1.5 : 1), t * 78], seam = k => Array.from({ length: 8 }, (_, i) => { const [w, y] = edge(i / 7); return [w * k, y] }), ks = [-1, -0.74, -0.32, 0.32, 0.74, 1]
  for (let i = 0; i < 5; i++) b.soft([...seam(ks[i]), ...seam(ks[i + 1]).reverse()], i % 2 ? P : O)
  b.dots([...seam(-1), ...seam(-0.5).reverse()], 4.4, 0.6, 3.2, N); b.comb(41, 20, 27, 60, 9, -12, 2, 1, N); b.soft([[-11, 77], [0, 80], [11, 77], [9, 82], [0, 84], [-9, 82]], N)
}
const basket = (b, people = true) => {
  b.poly([[-10, 0], [10, 0], [8, 15], [-8, 15]], P); b.rect(-11, -1.4, 22, 3, N, 0.2); for (let i = 0; i < 4; i++) b.gouge(-8, 4 + i * 3, 8, 4 + i * 3, 0.6, N)
  if (people) { b.oval(-4, -6, 2.5, 2.9, N); b.soft('-8,-1 -6,-4 -1,-4 0,-1', N); b.oval(4.4, -5, 2.3, 2.7, N); b.poly([[1.4, -6.6], [7.4, -6.6], [5, -9.6], [3, -9.6]], N, 0.1) }
}

/** A box for a ship, w by h. */
const crate = (b, x, y, w, h, c) => { b.rect(x, y, w, h, c, 0.5); const n = Math.round(w / 7); for (let i = 1; i < n; i++) b.gouge(x + i * w / n, y + 3, x + i * w / n + b.j(0.3), y + h - 3, 1, c === N ? P : N) }
const slice = (b, x, y, k, turn = 0) => b.at(x, y, k, q => { q.soft('-13,0! -13,-26 -18,-32 -16,-42 -6,-46 6,-46 16,-42 18,-32 13,-26 13,0!', O); q.soft('-10,-3! -10,-27 -14.6,-32.6 -13,-39.6 -5,-43 5,-43 13,-39.6 14.6,-32.6 10,-27 10,-3!', P); for (const [u, v] of [[-5, -34], [4, -30], [-3, -20], [5, -14], [-6, -9]]) q.oval(u, v, 1.4, 1.1, N) }, { turn })
const can = (b, x, y, k, c = O) => b.at(x, y, k, q => { q.poly([[-15, 0], [-15, -30], [-8, -37], [15, -37], [15, 0]], c, 0.4); q.poly([[-16, -31], [-22, -40], [-18, -43], [-9, -35]], N, 0.2); q.rect(-2, -42, 13, 4, N); q.line('-9,-7 9,-28', 2, N); q.line('9,-7 -9,-28', 2, N); q.gouge(12.4, -32, 12.4, -4, 1.6, P) })
const pail = (b, x, y, k, c = N) => b.at(x, y, k, q => { q.poly([[-13, -21], [13, -21], [10, 0], [-10, 0]], c, 0.4); q.rect(-14.4, -23, 28.8, 4, c === P ? N : P, 0.3); q.comb(-9, -15, -7, -3, 3, 9, 0, 1.1, c === N ? P : N) })
const flag = (b, x, y, h, c = O) => { b.soft([[x, y - h], [x + 9, y - h - 2], [x + 18, y - h + 2], [x + 28, y - h - 1], [x + 27, y - h + 14], [x + 17, y - h + 16], [x + 9, y - h + 12], [x, y - h + 15]], c) }
const book = (b, x, y, w, h, c, turn = 0) => b.at(x, y, 1, q => { const e = c === N ? P : N; q.rect(0, 0, w, h, c, 0.5); q.rect(8, 0, 3, h, e, 0.2); q.rect(w - 11, 0, 3, h, e, 0.2); q.gouge(w * 0.24, h / 2, w * 0.78, h / 2, 1.4, e) }, { turn })
/** A house 80 wide and 74 high, standing on 0. */
const house = (b, x, y, k, { door = L } = {}) => b.at(x, y, k, q => {
  q.rect(50, -80, 9, 20, O); q.rect(48.4, -82, 12, 3.4, N); q.rect(6, -42, 70, 42, P); q.poly([[-2, -38], [26, -70], [54, -38]], O); q.poly([[26, -70], [66, -68], [84, -38], [54, -38]], N); q.comb(34, -65, 58, -42, 7, 14, 1, 1.2); q.poly([[6, -38], [26, -61], [46, -38]], P)
  q.rect(21, -53, 10, 10, L); q.rect(25.4, -53, 1.2, 10, K, 0.1); q.rect(12, -31, 13, 14, L); q.rect(17.8, -31, 1.4, 14, K, 0.1); q.rect(12, -25, 13, 1.4, K, 0.1); q.rect(54, -31, 15, 14, L); q.rect(60.8, -31, 1.4, 14, K, 0.1); q.rect(54, -25, 15, 1.4, K, 0.1)
  q.rect(31, -31, 15, 31, N); if (door === L) q.rect(33.6, -28, 10, 28, L, 0.2); else q.oval(42.6, -15, 1.1, 1.1, L); for (const v of [-10, -5]) { q.gouge(9, v, 28, v, 0.9, N); q.gouge(50, v, 73, v, 0.9, N) }
})
const steam = (b, x, y, k, c = P) => b.at(x, y, k, q => q.soft('0,0 -6,-3 -8,-10 -15,-13 -17,-22 -6,-22 0,-14 9,-12 8,-4', c))
const shadeOf = (b, p, c = N) => b.dots(p, 5, 0.3, 3.7, c)
const stop = (b, x, y, h) => { b.rect(x - 1.2, y - h, 2.4, h, N); b.oval(x, y - h - 7, 9, 9, O); b.rect(x - 9.6, y - h - 9.4, 19.2, 4.8, P, 0.2) }
/** A streetcar 122 long and 70 high. */
const car = b => {
  b.line('46,16 88,1', 1.5, N, false); b.rect(12, 8, 92, 5, N); b.rect(28, 4.6, 48, 4, N)
  b.soft('1,20! 5,13 14,11.6! 108,11.6! 116,17 121,34! 121.6,60! 119,64! 3,64! 0.6,60!', O); b.poly([[3, 20], [116, 20], [121, 41], [1, 41]], P)
  for (let i = 0; i < 5; i++) { const x = 7 + i * 17; b.rect(x, 23, 13.6, 15, L, 0.3); if (i !== 3) { b.oval(x + 6 + b.j(2), 30.4, 2.7, 3.2, K); b.soft([[x + 1.4, 38.4], [x + 3, 34.4], [x + 6.4, 33], [x + 10, 34.4], [x + 11.6, 38.4]], K) } }
  b.poly([[95, 22], [109, 22], [116, 38.6], [95, 38.6]], L, 0.3); b.rect(91.6, 20, 2, 42, N, 0.2); b.rect(1, 45, 120, 3.2, N, 0.3); b.comb(6, 51, 88, 51, 19, 1, 11, 1, N); b.oval(117, 53, 3, 3, L)
  for (const x of [20, 37, 86, 103]) { b.oval(x, 65, 6.4, 6.4, N); b.oval(x, 65, 2.3, 2.3, P) }
}

export const MOMENTS = {
  ship: [
    { form: 'out', size: [206, 212], from: [0, -24, -1.5], to: [0, 3, 1],
      still(b) {
        b.line('98,0 98,20', 1.6, N, false)
        slab(b, 2, 203, 202, 9)
        const rows = [[O, P, N], [N, O, P], [null, N, O]]; rows.forEach((r, k) => r.forEach((c, i) => c && crate(b, 76 + i * 43, 179 - k * 24.6, 41, 23, c)))
        crate(b, 162, 105, 41, 23, P)
        b.at(34, 203, 1.14, q => { walking(q, { k: P, hat: 'toque', arm: '16,-52', step: 4 }); q.line('2,-40 10,-46 17,-52', 4.4, P) })
      },
      move(b) { b.line('98,0 98,66', 1.6, N, false); b.oval(98, 68, 4, 4, O); b.line('98,70 80,86', 1.4, N, false); b.line('98,70 116,86', 1.4, N, false); b.rect(74, 85, 47, 4, N); crate(b, 77, 90, 41, 23, O) } },
    { form: 'band', ground: 'sea', size: [104, 78], side: 'right', run: [128, 66],
      still(b) {
        b.rect(6, 62, 98, 16, N, 0.8); b.comb(12, 68, 90, 68, 6, 9, 0, 1.2); b.rect(60, 34, 34, 28, P); b.poly([[56, 35], [77, 20], [98, 35]], O); b.rect(66, 42, 8, 9, L); b.rect(80, 42, 9, 20, N)
        b.rect(30, 6, 3, 56, O); b.rect(39, 6, 3, 56, O); for (let i = 0; i < 6; i++) b.line([[31, 8 + i * 9], [41, 17 + i * 9]], 1.4, O, false); b.rect(4, 8, 48, 3, O); b.line('8,11 8,30', 1.3, N, false); b.oval(8, 32, 2.6, 2.6, O)
      },
      move(b) {
        b.rect(16, 18, 20, 26, P); b.rect(14, 16, 24, 3, N); for (const y of [23, 31]) for (const x of [19.6, 27]) b.rect(x, y, 4.6, 4.6, L, 0.2); b.rect(22, 5, 6, 12, O); b.soft('22,4 17,2 13,-1 20,-2 28,1', P)
        ;[[O, P, N, O], [N, O, P]].forEach((r, k) => r.forEach((c, i) => crate(b, 42 + i * 17.6, 32 - k * 12, 16.8, 11.4, c)))
        b.poly([[4, 43], [126, 40], [118, 54], [114, 66], [13, 66]], N, 0.6); b.poly([[9, 56], [117, 56], [114, 66], [13, 66]], O); b.comb(12, 47, 14, 53, 3, 13, 0, 0.9)
      } },
    { form: 'end', size: [236, 118], from: [12, 0, -5], to: [-6, 0, 5], around: [58, 104],
      still(b) {
        b.poly([[0, 101], [122, 101], [122, 118], [0, 118]], N, 0.8); for (let i = 0; i < 14; i++) { const x = 4 + b.r() * 96, y = 105 + (i % 3) * 4; b.gouge(x, y, x + 9 + b.r() * 9, y + b.j(0.5), 1.4) }
        b.rect(118, 86, 118, 32, N, 0.8); b.rect(114, 82, 122, 6, P); b.comb(126, 96, 222, 96, 6, 10, 0, 1.2)
        b.poly([[150, 83], [152, 66], [172, 66], [174, 83]], O); b.rect(148, 62, 28, 5.4, N); b.at(163, 82, 1.04, q => sitting(q, { k: N, hat: 'toque' }), { flip: true })
        crate(b, 190, 58, 44, 24, P); crate(b, 194, 33, 40, 24, O)
      },
      move(b) {
        // a boat folded from the paper
        b.poly([[32, 84], [58, 62], [84, 84]], P, 0.3); b.line('58,63 58,84', 1, N, false); b.poly([[22, 84], [94, 84], [80, 102], [36, 102]], P, 0.4); b.line('24,85 92,85', 1.4, N, false); for (let i = 0; i < 3; i++) { b.gouge(38 + i * 2, 90 + i * 4, 56, 90 + i * 4, 1, N); b.gouge(62, 90 + i * 4, 80 - i * 2, 90 + i * 4, 1, N) } b.oval(66, 77, 3.4, 3.4, O)
      } },
  ],

  bank: [
    { form: 'out', size: [212, 206], more: 180, from: [-26, 19.6, 0], to: [10.4, -7.8, 0],
      still(b) {
        for (const x of [142, 180, 218, 256, 294, 332, 370]) { b.rect(x - 4, 2, 32, 7, P); b.rect(x, 9, 24, 54, P); for (let k = 0; k < 4; k++) b.gouge(x + 4 + k * 5.4, 12, x + 4 + k * 5.4 + b.j(0.5), 60, 1.4, N); b.rect(x - 4, 62, 32, 7, P) }
        b.rect(168, 9, 11, 54, L); b.rect(320, 9, 11, 54, L)
        const step = [[394, 206], [394, 70], [128, 70]]; for (let i = 0; i < 8; i++) step.push([128 - i * 16, 70 + (i + 1) * 16], [128 - (i + 1) * 16, 70 + (i + 1) * 16]); step.push([0, 206])
        b.poly(step, N, 0.5); for (let i = 0; i < 9; i++) b.rect(128 - i * 16 - 1, 69 + i * 16, i ? 19 : 267, 4.4, P, 0.4)
        b.comb(120, 96, 34, 182, 9, 26, 0, 1.6); b.dots([[212, 100], [394, 100], [394, 206], [106, 206]], 6, 0.6, 3.6, O)
      },
      move(b) { b.at(86, 116, 1.16, q => { walking(q, { k: O, hat: 'toque', scarf: P, arm: '13,-24', step: 7 }); bag(q, 18, -4, 0.86, P) }) } },
    { form: 'in', size: [142, 168], behind: true, clip: [16, 6, 12, 6], from: [0, 4, 0], to: [0, -33, 0],
      back(b) { b.rect(22, 24, 98, 124, L, 0.2); b.oval(66, 88, 10, 11, K); b.soft('38,148! 42,114 54,102 66,99 80,102 92,114 96,148!', K); b.poly([[88, 126], [112, 126], [106, 108], [94, 108]], O); b.rect(98.6, 126, 2.6, 24, K) },
      move(b) { b.rect(20, 0, 102, 88, O, 0.3); b.dots([[20, 22], [122, 22], [122, 88], [20, 88]], 5, 0.4, 3.4, N); b.rect(18, 86, 106, 5, N); b.line('70,91 70,104', 1.2, N, false); b.oval(70, 106, 2.6, 2.6, N) },
      still(b) {
        b.holed([[4, 14], [138, 14], [138, 158], [4, 158]], [[[20, 24], [122, 24], [122, 148], [20, 148]]], N)
        b.holed([[14, 18], [128, 18], [128, 152], [14, 152]], [[[20, 24], [122, 24], [122, 148], [20, 148]]], P); b.rect(69, 24, 4, 124, P); b.rect(20, 84, 102, 4, P)
        b.poly([[0, 14], [71, 0], [142, 14]], P); b.rect(2, 156, 138, 9, P); b.comb(7, 26, 7, 148, 11, 5, 0, 1.1); b.comb(134, 26, 134, 148, 11, -5, 0, 1.1)
      } },
    { form: 'end', size: [236, 118], from: [-14, 0, 0], to: [7, 0, 0],
      still(b) {
        for (const x of [158, 200]) { b.rect(x, 0, 28, 66, P); for (let k = 0; k < 4; k++) b.gouge(x + 5 + k * 6, 3, x + 5 + k * 6 + b.j(0.5), 62, 1.5, N); b.rect(x - 5, 64, 38, 8, P) } b.rect(190, 0, 8, 64, L)
        for (let i = 0; i < 3; i++) { b.rect(138 - i * 20, 72 + i * 15.4, 110 + i * 20, 15.4, N, 0.5); b.rect(136 - i * 20, 71 + i * 15.4, 112 + i * 20, 4.4, P, 0.3) }
        b.comb(150, 82, 220, 82, 4, 13, 0, 1.3); b.comb(130, 97, 224, 97, 5, 15, 0, 1.3); b.comb(110, 113, 224, 113, 6, 15, 0, 1.3)
        b.at(112, 118, 1.12, q => sitting(q, { k: O, hat: 'toque', scarf: P }), { flip: true }); bag(b, 136, 101, 0.9, N)
      },
      move(b) { pigeon(b, 52, 117, 1.1); pigeon(b, 26, 117, 0.9, { c: P }) } },
  ],

  queue: [
    { form: 'band', size: [76, 78], side: 'right', run: [206, 70], from: [0, 0, 0],
      still(b) {
        b.rect(10, 4, 66, 74, N, 0.5); b.rect(6, 1, 70, 5, P); b.poly([[20, 16], [66, 16], [71, 27], [15, 27]], O); for (let i = 0; i < 4; i++) b.poly([[25 + i * 11, 16], [30 + i * 11, 16], [31 + i * 12, 27], [25 + i * 12, 27]], P, 0.2)
        b.rect(26, 31, 34, 47, L); b.poly([[26, 31], [44, 35], [44, 78], [26, 78]], P, 0.3); b.oval(40, 57, 1.8, 1.8, N); b.rect(30, 39, 9, 14, N, 0.2)
      },
      move(b) { [[14, P, 'toque', O], [56, O, 'hair', P], [100, N, 'brim', O], [142, P, 'hood', O], [182, N, 'toque', P]].forEach(([x, k, hat, scarf], i) => b.at(x, 69 + (i % 2), 1.02 + (i % 3) * 0.04, q => (i === 2 || i === 4 ? walking(q, { k, hat, scarf, step: 5, arm: '9,-26' }) : waiting(q, { k, hat, scarf, bag: i === 1 })))) } },
    { form: 'out', size: [164, 204], behind: true, clip: [42, 0, 0, 0], from: [0, -28, 0], to: [0, 4, 0],
      still(b) {
        b.rect(110, 70, 12, 126, N); b.rect(94, 190, 46, 8, N); b.soft('70,84! 66,60 72,34 94,20 122,20 144,34 152,58 150,84!', O); b.dots('~112,84! 118,24 144,34 152,58 150,84!', 5, 0.3, 3.4, N); b.oval(114, 51, 21, 21, P); b.poly([[110, 38], [118, 38], [118, 52], [126, 52], [114, 65], [102, 52], [110, 52]], N, 0.4); b.rect(66, 82, 88, 8, N); b.gouge(76, 60, 86, 34, 3, P, -2)
        slab(b, 2, 195, 158, 9); b.at(42, 195, 1.3, q => { walking(q, { k: N, hat: 'toque', arm: '13,-47 24,-46', step: 4 }) })
      },
      // one more ticket for one more person
      move(b) { b.rect(76, 40, 20, 114, P, 0.3); for (let i = 0; i < 4; i++) { const y = 98 + i * 14; b.line([[76, y], [96, y]], 1, N, false); b.oval(86, y - 7, 3.2, 3.2, i % 2 ? N : O) } } },
    { form: 'end', size: [236, 118], fades: true, behind: true,
      still(b) {
        lamp(b, 26, 118, 86); b.rect(64, 96, 164, 6, O); for (const x of [74, 144, 214]) b.rect(x, 102, 6, 16, N); b.rect(66, 72, 160, 4, O); for (const x of [70, 145, 218]) b.rect(x, 74, 3.4, 24, N)
        ;[[96, P, 'toque', O], [148, O, 'hair', P], [202, N, 'brim', O]].forEach(([x, k, hat, scarf], i) => b.at(x, 118, 1.12, q => sitting(q, { k, hat, scarf, read: i !== 1 }), { flip: true }))
      },
      move(b) { b.dots('~26,24 6,60 -10,116 74,116 46,60', 6, 1, 3.8, L) } },
  ],

  pump: [
    { form: 'tall', size: [118, 292], from: [0, -13, 0], to: [0, 33, 0],
      still(b) {
        b.line('112,0 112,22 100,36 86,40', 7, N); b.line('110,2 110,21 99,33 88,37', 1.4, P)
        b.poly([[92, 30], [58, 28], [44, 36], [26, 66], [34, 72], [52, 52], [64, 50], [66, 78], [80, 78], [80, 52], [92, 50]], O, 0.5); b.poly([[86, 27], [94, 27], [94, 53], [86, 53]], N); b.line('54,53 52,68 66,71', 3, N); b.dots([[64, 30], [92, 30], [92, 50], [78, 78], [66, 78], [64, 50]], 4.6, 0.6, 3, N)
        can(b, 60, 282, 1.6); slab(b, 0, 281, 118, 9)
      },
      move(b) { b.soft('29,88! 36,101 38,110 29,117 20,110 22,101', N); b.gouge(25, 105, 28, 112, 1.6) } },
    { form: 'band', size: [84, 78], side: 'left', run: [126, 62],
      still(b) { b.poly([[14, 78], [14, 24], [18, 19], [44, 19], [48, 24], [48, 78]], O); b.oval(31, 10, 9, 9, P); b.oval(31, 10, 6, 6, L); b.rect(18, 27, 26, 17, N); b.rect(20.6, 30, 21, 4.4, P, 0.2); b.rect(20.6, 36.6, 21, 4.4, P, 0.2); b.dots([[14, 50], [30, 50], [30, 78], [14, 78]], 4, 0.6, 3, N); b.line('48,34 60,38 66,54 62,70 72,74 84,72', 3, N) },
      move(b) {
        b.soft('8,46! 9,34 22,30 38,29! 48,14 58,11 82,11 94,16 102,29! 118,33 122,42 122,50! 8,50!', N); b.poly([[44, 28], [52, 17], [68, 16], [68, 28]], L, 0.3); b.poly([[72, 16], [86, 17], [94, 28], [72, 28]], L, 0.3); b.oval(80, 24, 3, 3.6, K); b.gouge(12, 40, 116, 40, 1.4)
        b.oval(118, 39, 2.6, 2.6, L); b.rect(2, 44, 12, 5, O); for (const x of [32, 98]) { b.oval(x, 50, 11, 11, N); b.oval(x, 50, 8, 8, P); b.oval(x, 50, 3, 3, O) }
      } },
    { form: 'end', size: [236, 118], from: [0, 0, 42], to: [0, 0, -34], around: [160, 112],
      still(b) {
        const half = r => Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 + i / 32); return [160 + Math.cos(a) * r, 112 + Math.sin(a) * r] })
        b.poly([...half(76), [236, 118], [84, 118]], N, 0.3); b.poly([...half(68)], P, 0.3); b.poly([...half(68).slice(0, 10), ...half(50).slice(0, 10).reverse()], O, 0.3)
        for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + (i + 0.5) / 9); b.at(160 + Math.cos(a) * 60, 112 + Math.sin(a) * 60, 1, q => q.rect(-5, -1.6, i % 2 ? 7 : 12, 3.2, N, 0.2), { turn: a * 180 / Math.PI }) }
        b.dots([...half(46)], 5, 0.3, 2.6, N); can(b, 48, 118, 0.62, N); b.at(48, 118, 1.12, q => sitting(q, { k: P, hat: 'hood' }), { flip: true })
      },
      move(b) { b.at(160, 112, 1, q => { q.poly([[-3.4, 6], [3.4, 6], [1.4, -56], [-1.4, -56]], O, 0.2) }, { turn: -28 }); b.oval(160, 112, 8, 8, N) } },
  ],

  streetcar: [
    { form: 'band', size: [30, 74], side: 'right', run: [204, 74],
      still(b) { stop(b, 14, 74, 54) },
      move(b) { b.at(24, 72, 1, q => running(q, { k: P })); paper(b, 46, 34, { k: 0.6, turn: -20 }); b.at(80, 2, 1, car); for (const y of [30, 42, 54]) b.gouge(76, y, 62 - b.r() * 8, y + b.j(1), 1.4, N) } },
    { form: 'out', size: [184, 214], from: [2, 13, -6], to: [-2, -9, 7], around: [96, 90],
      still(b) {
        slab(b, 2, 205, 180, 9); stop(b, 156, 205, 118); b.rect(128, 158, 40, 5, O); b.rect(132, 163, 4, 42, N); b.rect(160, 163, 4, 42, N)
        // bent over, out of breath
        b.at(84, 205, 1.3, q => {
          q.poly([[-12, -24], [-4, -25], [-3, -13], [-5, 0], [-10, 0], [-10, -12]], P); q.poly([[-7, -26], [2, -24], [7, -13], [6, 0], [1, 0], [1, -11]], P); q.poly([[-10, -3], [-5, -3], [-1, 0], [-10, 0]], P, 0.2); q.poly([[1, -3], [6, -3], [10, 0], [1, 0]], P, 0.2)
          q.soft('-13,-22! -16,-33 -9,-41 4,-44 13,-41 14,-34! 5,-30 3,-21!', P); q.comb(-12, -34, 6, -40, 6, 3, 8, 0.8, N); q.line('9,-37 11,-26 6,-18', 4.2, P)
          q.soft('14,-38 13,-45 18,-49 24,-47 26,-41 27,-38! 24,-36 21,-34 16,-34', P); q.soft('10,-43! 15,-40 17,-35 12,-32 8,-35', O); q.soft('10,-37! 4,-30 6,-20! 11,-22 12,-32', O)
        })
      },
      move(b) { for (const [x, y, k, t] of [[34, 150, 1, -24], [62, 98, 1.1, 18], [26, 74, 0.9, 40], [104, 60, 1.2, -12], [66, 30, 1, 28], [132, 22, 0.9, -34]]) paper(b, x, y, { k, turn: t }); b.at(118, 104, 1.5, q => { q.soft('-5.2,2! -4.6,-4 0,-7 4,-4.6 5,1!', O); q.oval(-0.8, -8, 2, 2, P) }, { turn: 24 }) } },
    { form: 'end', size: [236, 118], from: [34, 0, 0], to: [0, 0, 0],
      still(b) { stop(b, 24, 118, 78); b.rect(44, 98, 62, 5, O); b.rect(50, 103, 4, 15, N); b.rect(96, 103, 4, 15, N); b.at(80, 118, 1.12, q => sitting(q, { k: P, hat: 'toque' }), { flip: true }); b.rect(128, 114, 108, 3, N, 0.4) },
      move(b) {
        b.at(296, 26, 1.28, q => car(q), { flip: true }); b.dots('~142,92 118,78 96,72 96,116 142,104', 5.4, 2.4, 3, L)
      } },
  ],

  loaf: [
    { form: 'out', size: [216, 186], more: 180, from: [0, 0, 13], to: [0, 0, -19], around: [206, 60],
      still(b) {
        b.soft('112,162! 112,92 104,82 110,64 130,56 150,60 164,54 184,60 202,54 222,60 240,54 260,60 280,55 300,61 318,55 338,60 358,54 378,60 398,56! 398,162!', O); b.dots('~156,162! 156,72 216,66 398,66! 398,162!', 5, 0.4, 3.8, N); for (const x of [238, 280, 322, 364]) b.gouge(x, 60, x + 13, 78, 4.4, P, 1)
        b.soft('98,162! 98,98 88,88 91,71 106,61 124,62 140,67 147,80 140,92 141,162!', N); b.soft('101,160! 101,97 92,87 95,73 107,65 124,65 137,70 143,80 137,91 137.6,160!', P); for (let i = 0; i < 14; i++) b.oval(106 + b.r() * 26, 74 + b.r() * 78, 1 + b.r() * 1.5, 0.8 + b.r(), N)
        slice(b, 54, 163, 1.16, -38); slice(b, 78, 162, 1.5, -13)
        b.rect(4, 160, 394, 8, P); b.rect(10, 167, 388, 9, N, 0.7); b.comb(18, 171, 380, 171, 21, 11, 0, 1.2)
        for (const [x, y] of [[92, 158], [100, 157], [20, 158]]) b.oval(x, y, 1.8, 1.2, O)
      },
      move(b) { b.poly([[92, 30], [172, 34], [172, 52], [104, 48], [94, 40]], P, 0.4); for (let i = 0; i < 9; i++) b.poly([[104 + i * 7, 48.4 + i * 0.4], [111 + i * 7, 48.8 + i * 0.4], [107 + i * 7, 51.8 + i * 0.4]], P, 0.1); b.gouge(100, 36, 168, 39, 1.2, N); b.poly([[170, 31], [212, 34], [215, 42], [212, 54], [170, 55]], N, 0.4); b.oval(182, 43, 2, 2, P); b.oval(200, 44, 2, 2, P) } },
    { form: 'band', size: [92, 70], side: 'left', run: [196, 78],
      still(b) { b.soft('4,70! 4,28 0,20 6,8 24,4 40,8 54,3 70,9 80,22 78,40 82,70!', O); b.dots('~4,70! 4,30 44,26 78,40 82,70!', 5, 0.4, 3.4, N); for (const x of [18, 38, 58]) b.gouge(x - 6, 11, x + 5, 22, 3.6, P, 1); b.soft('76,70! 72,52 78,40 82,32 86,52 88,70!', P) },
      move(b) { [[36, N, 'toque', O], [92, P, 'brim', O], [148, O, 'hair', P]].forEach(([x, k, hat, scarf], i) => b.at(x, 77, 0.94, q => { slice(q, 9, -52 + i, 0.72, 82 + i * 5); walking(q, { k, hat, scarf, arm: '8,-54', step: 8 - i }) })); for (const x of [8, 20, 64, 120]) b.oval(x, 75.6, 1.6, 1.1, O) } },
    { form: 'end', size: [236, 118], from: [14, 0, 0], to: [-9, 0, 0],
      still(b) {
        b.soft('142,118! 142,72 136,62 142,48 158,42 176,46 194,40 214,46 226,58 224,80 230,118!', O); b.dots('~178,118! 178,60 224,60 230,118!', 5, 0.4, 3.6, N); b.gouge(164, 48, 176, 62, 4, P, 1); b.gouge(188, 46, 200, 60, 4, P, 1)
        b.at(110, 118, 1.12, q => sitting(q, { k: N, hat: 'toque' }), { flip: true }); b.soft('98,118! 98,102 104,98 122,98 127,103 127,118!', O); b.rect(97, 99, 30, 3, P, 0.3)
        slice(b, 138, 118, 1, 12); for (const x of [18, 30, 58, 66]) b.oval(x, 116.6, 1.7, 1.2, O)
      },
      move(b) { pigeon(b, 42, 117, 1.2, { flip: true }) } },
  ],

  gate: [
    { form: 'out', size: [196, 214], behind: true, from: [0, -17, 0], to: [0, 8, 0],
      back(b) { b.soft('80,206! 80,104 90,82 106,70 125,66 144,70 160,82 170,104 170,206!', L) },
      still(b) {
        for (let i = 0; i < 5; i++) b.rect(62 + i * 27, 2, 16, 18, P)
        const arch = '~82,206! 82,104 90,84 106,72 125,68 144,72 160,84 168,104 168,206!'
        b.holed([[56, 18], [194, 18], [194, 206], [56, 206]], [arch], N); b.holed([[62, 24], [188, 24], [188, 206], [62, 206]], [[[65, 27], [185, 27], [185, 206], [65, 206]]], P)
        for (let i = 0; i < 11; i++) { const a = Math.PI * (1 + i / 10); b.at(125 + Math.cos(a) * 48, 110 + Math.sin(a) * 47, 1, q => q.rect(-3.6, -5.6, 8, 10.6, O, 0.4), { turn: a * 180 / Math.PI }) }
        for (let i = 0; i < 7; i++) { b.rect(72.6, 120 + i * 12, 8, 9.4, O, 0.4); b.rect(169.4, 120 + i * 12, 8, 9.4, O, 0.4) }
        for (let i = 0; i < 7; i++) { const x = 89 + i * 12, y = 49 + Math.abs(3 - i) * 2.6; b.line([[x, 28], [x, 38], [x + (i < 3 ? -4 : i > 3 ? 4 : 0), y]], 1.5, P, false); b.oval(x + (i < 3 ? -4 : i > 3 ? 4 : 0), y, 2.4, 2.4, P) }
        slab(b, 4, 205, 190)
        // the bag is under it, and somebody is pulling
        bag(b, 105, 205, 1.35); b.line('90,184 74,176 60,177', 2, O)
        b.at(38, 205, 1.12, q => walking(q, { k: P, hat: 'brim', arm: '-13,-26', step: 9 }), { flip: true }); b.line('38,166 50,172 60,177', 5, P); b.oval(61, 177, 3, 3, P)
      },
      move(b) { portcullis(b, 84, 40, 82, 128, 7, K) } },
    { form: 'band', size: [112, 74], side: 'right', run: [76, 72],
      still(b) {
        // another gate, further on, and this one is open
        for (let i = 0; i < 4; i++) b.rect(34 + i * 17, 6, 10, 9, P)
        b.holed([[30, 14], [98, 14], [98, 72], [30, 72]], ['~46,72! 46,46 52,36 64,31 76,36 82,46 82,72!'], N); b.soft('47,72! 47,47 53,37 64,32.6 75,37 81,47 81,72!', L)
        for (let i = 0; i < 6; i++) { b.gouge(34, 24 + i * 9, 42, 24 + i * 9, 1); b.gouge(94, 24 + i * 9, 87, 24 + i * 9, 1) }
        for (let i = 0; i < 7; i++) b.rect(49 + i * 4.8, 30, 1.8, 10 + (i % 2), K, 0.2)
        lamp(b, 14, 72, 34)
      },
      move(b) { b.at(32, 71, 1.05, q => { walking(q, { k: P, hat: 'brim', arm: '15,-25', step: 10 }); bag(q, 21, -5, 0.8) }) } },
    { form: 'end', size: [236, 118], fades: true, behind: true,
      still(b) {
        for (let i = 0; i < 6; i++) b.rect(110 + i * 21, 20, 12, 12, P)
        b.holed([[104, 31], [232, 31], [232, 118], [104, 118]], ['~146,118! 146,76 153,63 168,57 183,63 190,76 190,118!'], N); b.rect(146, 56, 44, 62, P); portcullis(b, 147, 58, 42, 60, 6, N)
        b.holed([[104, 31], [232, 31], [232, 118], [104, 118]], ['~146,118! 146,76 153,63 168,57 183,63 190,76 190,118!'], N)
        for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i / 8); b.at(168 + Math.cos(a) * 27, 82 + Math.sin(a) * 29, 1, q => q.rect(-2.6, -3.6, 6, 7, O, 0.3), { turn: a * 180 / Math.PI }) }
        b.comb(110, 42, 110, 108, 8, 14, 0, 1.1); b.comb(228, 42, 228, 108, 8, -14, 0, 1.1)
        lamp(b, 88, 118, 84); bag(b, 54, 118, 1.1)
        b.at(54, 118, 1.12, q => sitting(q, { k: P, hat: 'brim' }), { flip: true })
      },
      move(b) { b.dots('~88,24 70,60 52,112 124,112 106,60', 6, 1, 3.8, L) } },
  ],

  balloon: [
    { form: 'tall', size: [124, 300], from: [0, -20, -3], to: [0, 16, 4], around: [60, 96],
      still(b) {
        cloud(b, 24, 60, 1.1); cloud(b, 100, 128, 0.9, P); cloud(b, 18, 178, 0.8)
        b.at(4, 292, 0.86, q => roofs(q, 0, 0, 4, [1])); slab(b, 0, 291, 124, 7)
      },
      move(b) { b.at(62, 34, 1, q => { envelope(q); for (const x of [-9, -3, 3, 9]) q.line([[x, 81], [x * 0.86, 97]], 0.9, N, false); q.poly([[-1.6, 86], [1.6, 86], [0, 80]], L, 0.1); q.at(0, 97, 1, z => basket(z)) }) } },
    { form: 'band', size: [288, 46], side: 'right', over: true, run: [104, 132],
      still(b) { b.at(6, 45, 1, q => roofs(q, 0, 0, 8, [2, 6])) },
      move(b) { b.at(66, 2, 0.74, q => { envelope(q, 42); for (const x of [-9, -3, 3, 9]) q.line([[x, 81], [x * 0.86, 94]], 1, N, false); q.at(0, 94, 1, z => basket(z)) }, { turn: 24 }); for (let i = 0; i < 3; i++) b.gouge(4 + i * 4, 66 + i * 7, 20 + i * 3, 65 + i * 7, 1.3, N) } },
    { form: 'end', size: [236, 118], from: [16, 0, 0], to: [-8, 0, 0],
      still(b) {
        // all the air is out of it, over somebody's roof
        b.poly([[128, 118], [128, 70], [122, 70], [172, 22], [222, 70], [216, 70], [216, 118]], N, 0.6); b.rect(194, 18, 10, 28, N); b.rect(138, 84, 16, 20, L); b.rect(145, 84, 1.8, 20, K, 0.1); b.rect(138, 93, 16, 1.8, K, 0.1); b.rect(184, 82, 18, 36, P); b.rect(187, 85, 12, 33, N)
        b.soft('112,96! 118,76 140,52 164,20! 172,14 178,20! 170,52 154,60 148,84 138,78 130,98 120,92!', O); b.soft('164,20! 172,13 178,20! 190,44 192,62 180,54 170,64 158,58 162,40!', P); b.soft('178,20! 206,42 226,66 236,90! 224,86 216,94 206,70 196,72 192,62 190,42!', O)
        b.dots('~112,96! 118,76 140,52 164,20! 150,60 130,98!', 4.4, 0.4, 3, N); b.gouge(174, 24, 182, 52, 1.6, N); b.gouge(196, 42, 220, 78, 1.5, N); b.gouge(160, 32, 142, 60, 1.6, N)
        b.at(56, 101, 1.15, q => basket(q, false)); b.at(48, 101, 1.05, q => sitting(q, { k: N, hat: 'brim' }), { flip: true }); b.rect(43, 100, 27, 3.4, N, 0.3)
      },
      move(b) { pigeon(b, 96, 117, 1, { flip: true, c: P }) } },
  ],

  vault: [
    { form: 'out', size: [214, 200], from: [18, 0, 32], to: [-7, 0, -13], around: [78, 116],
      still(b) {
        b.rect(76, 8, 136, 184, N, 0.7); b.rect(71, 3, 141, 8, P); b.comb(204, 22, 204, 180, 14, -13, 0, 1.4); b.comb(82, 22, 82, 52, 4, 18, 0, 1.3)
        b.oval(142, 116, 62, 62, P); b.oval(142, 116, 56, 56, L)
        for (const y of [96, 126]) b.rect(94, y, 94, 3.4, K, 0.4)
        for (let i = 0; i < 9; i++) b.rect(106 + i * 8, 80 + (i * 7) % 6, 6, 16 - (i * 7) % 6, i % 3 === 1 ? O : K, 0.4)
        for (let i = 0; i < 9; i++) b.rect(100 + i * 9, 110 + (i * 5) % 7, 6.6, 16 - (i * 5) % 7, i % 4 === 2 ? O : K, 0.4)
        b.at(164, 173, 1.04, q => walking(q, { k: K, hat: 'hair', arm: '12,-30', step: 7 }), { flip: true }); b.at(144, 146, 0.9, q => paper(q, 0, 0, { turn: -8 }))
        slab(b, 4, 176, 208, 9)
      },
      move(b) {
        b.oval(62, 116, 60, 60, N); b.oval(60, 116, 57, 57, P); b.oval(60, 116, 50, 50, N); b.oval(60, 116, 47, 47, O)
        for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; b.oval(60 + Math.cos(a) * 53.5, 116 + Math.sin(a) * 53.5, 2, 2, N) }
        for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.at(60 + Math.cos(a) * 39, 116 + Math.sin(a) * 39, 1, q => q.rect(-5.6, -3.4, 11.6, 7, N, 0.3), { turn: a * 180 / Math.PI }) }
        b.dots(Array.from({ length: 26 }, (_, i) => { const a = i / 26 * Math.PI * 2; return [60 + Math.cos(a) * 47, 116 + Math.sin(a) * 47] }), 5, 0.2, 3.4, N)
        for (let i = 0; i < 5; i++) b.at(60, 116, 1, q => { q.poly([[-2.4, 0], [2.4, 0], [2, -29], [-2, -29]], P, 0.2); q.oval(0, -30, 4.4, 4.4, P) }, { turn: 14 + i * 72 })
        b.oval(60, 116, 10, 10, P); b.oval(60, 116, 4.4, 4.4, N)
      } },
    { form: 'band', size: [96, 74], side: 'left', run: [196, 74],
      still(b) { b.rect(0, 2, 84, 70, N, 0.6); b.oval(48, 40, 29, 31, P); b.oval(48, 40, 25, 27, L); b.rect(22, 52, 52, 20, L, 0.2); b.comb(4, 12, 4, 62, 6, 12, 0, 1.1); for (let i = 0; i < 3; i++) b.rect(34 + i * 9, 24 + i % 2 * 3, 6, 15 - i % 2 * 3, K, 0.3); b.rect(30, 38, 36, 2.6, K, 0.2) },
      move(b) {
        ;[[30, N, 'toque', O], [92, O, 'hair', P], [156, P, 'brim', O]].forEach(([x, k, hat, scarf], i) => b.at(x, 72, 1, q => { walking(q, { k, hat, scarf, arm: '13,-33', step: 8 - i }); for (let n = 0; n <= 2 + i; n++) q.at(18 + b.j(1), -31 - n * 3.4, 1, z => z.rect(-10, -3, 20, 3.4, P, 0.4)) }))
      } },
    { form: 'end', size: [236, 118], from: [0, 0, 0], to: [0, -4, 24], around: [186, 60], behind: true,
      still(b) {
        b.soft('140,58! 200,56! 206,62 206,112 200,118! 140,118! 134,112 134,62', O); b.dots('~172,58! 204,58! 204,118! 160,118!', 5, 0.3, 3.8, N); b.oval(170, 82, 8, 8, N); b.poly([[166.6, 86], [173.4, 86], [176, 104], [164, 104]], N, 0.3); b.gouge(141, 66, 141, 110, 2, P, 1); b.comb(146, 64, 160, 64, 4, 0, 6, 1.2, N)
        b.at(112, 118, 1.12, q => sitting(q, { k: P, hat: 'hair' }), { flip: true }); b.rect(98, 103, 30, 15, N); b.gouge(102, 109, 124, 109, 1.4)
        paper(b, 40, 113, { turn: 82, k: 0.8 })
      },
      move(b) { b.holed('~150,62! 150,34 158,20 170,16 182,20 190,34 190,62!', ['~160,64! 160,37 164,29 170,26 176,29 180,37 180,64!'], N); b.gouge(154, 58, 155, 34, 2, P, -1) } },
  ],

  peaks: [
    { form: 'out', size: [216, 218], more: 180, from: [-15, 17.4, 0], to: [9, -10.4, 0],
      still(b) {
        b.poly([[0, 218], [34, 176], [72, 128], [104, 86], [128, 56], [156, 20], [172, 6], [190, 26], [216, 62], [240, 98], [258, 86], [284, 56], [298, 46], [316, 64], [342, 96], [360, 90], [398, 128], [398, 218]], N, 1.1); b.poly([[298, 46], [316, 64], [328, 80], [318, 77], [310, 88], [300, 76], [290, 88], [282, 76], [270, 72], [284, 56]], P, 0.8)
        b.poly([[172, 6], [190, 26], [204, 46], [192, 44], [184, 58], [172, 46], [162, 62], [152, 48], [136, 58], [128, 56], [156, 20]], P, 0.8)
        b.poly([[190, 78], [216, 100], [236, 134], [246, 176], [264, 218], [150, 218], [186, 134]], O, 0.9); b.comb(214, 112, 186, 206, 10, -20, 10, 1.9, N); b.poly([[310, 104], [338, 122], [362, 164], [398, 200], [398, 218], [292, 218], [312, 158]], O, 0.9); b.comb(282, 92, 268, 204, 9, 13, 11, 1.6); b.comb(330, 134, 312, 208, 6, -14, 8, 1.8, N)
        b.comb(140, 74, 40, 196, 15, 15, 10, 1.7); b.comb(172, 76, 128, 180, 9, 15, 13, 1.6)
        for (const [x, y] of [[118, 66], [62, 138]]) b.line([[x - 7, y - 6], [x + 3, y + 4]], 2.2, O, false)
        b.line('118,62 96,92 62,133', 1.3, O)
      },
      move(b) { b.at(84, 124, 1.14, q => { climbing(q, { k: P, hat: 'toque', pack: O }); q.line('10,-64 14,-54', 2, P, false); q.line('5,-62 11,-66 18,-63', 2.4, P) }, { turn: 14 }) } },
    { form: 'in', size: [176, 132], fades: true, behind: true,
      still(b) {
        for (const [x, y] of [[26, 22], [58, 8], [128, 14], [160, 40], [18, 58]]) b.poly([[x, y - 5], [x + 1.4, y - 1.4], [x + 5, y], [x + 1.4, y + 1.4], [x, y + 5], [x - 1.4, y + 1.4], [x - 5, y], [x - 1.4, y - 1.4]], O, 0.1)
        b.soft('0,132! 6,116 40,108 90,112 140,106 170,114 176,132!', N); b.comb(12, 122, 160, 122, 8, 13, 0, 1.5)
        b.poly([[30, 112], [84, 34], [148, 110]], O, 0.7); b.poly([[56, 112], [84, 36], [106, 111]], L, 0.4); shadeOf(b, [[106, 111], [84, 36], [148, 110]]); b.line('84,36 80,28', 2.4, N, false); b.line('30,112 18,118', 1.4, N, false); b.line('148,110 162,116', 1.4, N, false)
        b.at(80, 112, 0.74, q => sitting(q, { k: K, hat: 'toque', read: false }))
      },
      move(b) { b.dots('~84,12 128,44 140,96 118,112! 50,112! 30,92 42,42', 6.6, 1.4, 3.4, L) } },
    { form: 'end', size: [236, 118], from: [0, 38, 0], to: [0, 0, 0], behind: true,
      still(b) {
        b.poly([[0, 118], [30, 96], [62, 84], [116, 84], [150, 62], [184, 40], [204, 36], [236, 56], [236, 118]], N, 1); b.poly([[184, 40], [204, 36], [236, 56], [236, 66], [220, 60], [212, 70], [200, 58], [190, 68], [180, 58], [168, 62], [150, 62]], P, 0.7); b.poly([[62, 84], [116, 84], [124, 80], [118, 92], [108, 88], [98, 95], [86, 89], [74, 95], [64, 90], [48, 92]], P, 0.6)
        b.comb(20, 108, 200, 104, 10, 15, 4, 1.7); b.rect(193, 0, 2.6, 40, N, 0.2)
        b.at(102, 85, 1.04, q => sitting(q, { k: O, hat: 'toque', scarf: P }), { flip: true }); b.soft('96,86! 96,72 102,68 112,69 114,86!', N); b.at(140, 74, 0.9, q => waiting(q, { k: P, hat: 'toque' }))
      },
      move(b) { flag(b, 195, 26, 22) } },
  ],

  racks: [
    { form: 'tall', size: [126, 288], fades: true,
      still(b) {
        b.rect(26, 10, 88, 270, N, 0.5); b.rect(21, 4, 98, 8, P); b.rect(30, 16, 3, 262, P, 0.3); b.rect(107, 16, 3, 262, P, 0.3)
        for (let i = 0; i < 12; i++) { const y = 20 + i * 18; b.rect(36, y, 68, 14, P, 0.3); b.rect(38, y + 2, 64, 10, N, 0.25); for (let k = 0; k < 4; k++) if ((i * 5 + k * 3) % 7 < 3) b.rect(40.6 + k * 12, y + 3.6, 8.4, 6.8, L, 0.2); b.oval(93, y + 5, 1.4, 1.4, i % 3 ? P : O); b.gouge(90, y + 9.4, 99, y + 9.4, 0.8) }
        b.poly([[46, 240], [94, 240], [97, 248], [43, 248]], O); slab(b, 0, 277, 126, 10)
        b.at(18, 277, 1.02, q => walking(q, { k: P, hat: 'hood', arm: '17,-40', step: 4 })); b.line('36,236 52,232 58,238', 2, O)
      },
      move(b) { for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) if ((i * 5 + k * 3) % 7 >= 3) b.rect(40.6 + k * 12, 23.6 + i * 18, 8.4, 6.8, L, 0.2) } },
    { form: 'band', size: [78, 78], side: 'right', run: [124, 72],
      still(b) { b.rect(4, 6, 74, 72, N, 0.6); b.rect(0, 1, 78, 7, P); b.rect(14, 16, 54, 62, O); shadeOf(b, [[14, 40], [68, 40], [68, 78], [14, 78]]); b.oval(41, 38, 10, 10, L); b.poly([[36.6, 42], [45.4, 42], [49, 64], [33, 64]], L, 0.3); b.comb(7, 14, 7, 72, 7, 5, 0, 1) },
      move(b) {
        b.at(44, 38, 1.5, q => { q.holed('~-26,0 -22,-9 -12,-11 -4,-6 -4,6 -12,11 -22,9', ['~-21,0 -18,-5 -13,-6.4 -8.4,-3 -8.4,3 -13,6.4 -18,5'], O); q.rect(-5, -2.4, 52, 4.8, O, 0.3); q.rect(34, 2, 4.4, 9, O, 0.2); q.rect(41.6, 2, 5, 11, O, 0.2) }, { turn: -7 })
        b.at(38, 71, 1.06, q => walking(q, { k: P, hat: 'brim', arm: '10,-29', step: 9 }))
      } },
    { form: 'end', size: [236, 118], fades: true,
      still(b) {
        for (const [x, h] of [[128, 92], [184, 70]]) { b.rect(x, 118 - h, 50, h, N, 0.5); b.rect(x - 3, 114 - h, 56, 6, P); for (let y = 126 - h, i = 0; y < 106; y += 15, i++) { b.rect(x + 5, y, 40, 11, P, 0.3); b.rect(x + 7, y + 1.8, 36, 7.4, N, 0.2); b.oval(x + 38, y + 5.4, 1.4, 1.4, i % 2 ? O : P) } }
        b.at(88, 118, 1.12, q => sitting(q, { k: P, hat: 'brim' }), { flip: true }); b.rect(72, 101, 34, 17, N); b.rect(75, 104, 26, 8, P, 0.2); b.rect(77, 105.6, 22, 5, N, 0.2)
        b.at(26, 80, 1.5, q => { q.holed('~-7,-9 -7,-17 0,-22 7,-17 7,-9 0,-5', ['~-3.4,-10 -3.4,-16 0,-18 3.4,-16 3.4,-10 0,-8'], O); q.rect(-1.8, -6, 3.6, 31, O, 0.2); q.rect(1, 14, 8, 3.4, O, 0.2); q.rect(1, 20, 6, 3.4, O, 0.2) }, { turn: -9 })
      },
      move(b) { for (const [x, h] of [[128, 92], [184, 70]]) for (let y = 126 - h; y < 106; y += 15) for (let k = 0; k < 3; k++) b.rect(x + 9.4 + k * 9, y + 2.8, 6.4, 5.2, L, 0.2) } },
  ],

  ledgers: [
    { form: 'out', size: [208, 214], from: [3, -5, 5], to: [-3, 3, -9], around: [150, 86],
      still(b) {
        slab(b, 2, 205, 204, 9)
        book(b, 96, 184, 108, 21, O); shadeOf(b, [[160, 185], [203, 185], [203, 204], [160, 204]]); book(b, 88, 166, 104, 18, N); book(b, 94, 146, 100, 20, P); book(b, 80, 129, 108, 17, O); book(b, 84, 109, 98, 20, N); book(b, 72, 93, 104, 16, P)
        b.at(48, 205, 1.3, q => pushing(q, { k: N }))
      },
      move(b) { book(b, 66, 78, 100, 17, O, -7); book(b, 54, 66, 104, 15, N, -11); book(b, 58, 50, 92, 17, P, -16); b.poly([[60, 34], [44, 18], [80, 4], [116, 8], [108, 24]], P, 0.5); b.gouge(56, 20, 84, 12, 1.3, N); b.gouge(64, 27, 100, 16, 1.3, N); b.at(172, 34, 1.1, q => paper(q, 0, 0, { turn: 26 })) } },
    { form: 'band', size: [90, 66], side: 'left', run: [150, 78],
      still(b) { for (let i = 0; i < 6; i++) { const h = [54, 60, 50, 62, 56, 46][i], c = [O, N, P, O, N, P][i]; b.at(4 + i * 13.4, 66, 1, q => { q.rect(0, -h, 12.4, h, c, 0.4); q.rect(0, -h + 8, 12.4, 3, c === N ? P : N, 0.2); q.rect(0, -14, 12.4, 3, c === N ? P : N, 0.2) }, { turn: i === 5 ? 9 : 0 }) } },
      move(b) {
        [[34, P, 'hair', O, 4], [104, O, 'toque', P, 5]].forEach(([x, k, hat, scarf, n]) => b.at(x, 77, 1, q => { walking(q, { k, hat, scarf, arm: '17,-26', step: 8 }); for (let i = 0; i < n; i++) { const c = [O, N, P][(i + (k === O ? 1 : 0)) % 3], u = 9 + b.j(3); q.rect(u, -34 - i * 7, 27, 6.6, c, 0.4); q.rect(u + 4, -34 - i * 7, 2.4, 6.6, c === N ? P : N, 0.2) } }))
      } },
    { form: 'end', size: [236, 118], from: [0, -10, 0], to: [0, 28, 0], behind: true,
      still(b) {
        book(b, 60, 101, 76, 17, N); b.at(98, 101, 1.08, q => sitting(q, { k: N, hat: 'toque' }), { flip: true }); book(b, 78, 85, 40, 16, O)
        b.soft('164,40! 220,40! 220,48 228,56 228,112 222,118! 162,118! 156,112 156,56 164,48', P); b.rect(160, 33, 64, 9, O)
        b.soft('160,118! 160,84 176,80 200,83 224,78 224,118!', L); for (let i = 0; i < 26; i++) b.at(166 + b.r() * 52, 86 + b.r() * 28, 1, q => { q.oval(0, 0, 5.4, 3, N); q.oval(0, -0.5, 4.2, 2, L) }); b.gouge(162, 58, 162, 98, 2.6, N, 1); b.rect(174, 33.4, 36, 3.4, N, 0.2)
      },
      move(b) { b.oval(192, 16, 11, 11, L); b.oval(192, 16, 7, 7, K); b.oval(192, 16, 5.4, 5.4, L) } },
  ],

  bridge: [
    { form: 'band', size: [122, 92], side: 'right', run: [100, 44],
      still(b) {
        b.line('4,64 26,52 60,8! 84,40 118,58', 2.6, N); b.rect(1, 62, 9, 30, N); b.rect(112, 56, 9, 36, N); for (const [x, y] of [[20, 56], [32, 44], [44, 30], [72, 26], [84, 41], [96, 50], [108, 55]]) b.line([[x, y], [x, 92]], 1.1, N, false)
        b.rect(48, 6, 6, 86, O); b.rect(66, 6, 6, 86, O); b.rect(45, 2, 30, 6, P); b.rect(52, 48, 16, 4, O); for (const y of [12, 54]) { b.line([[53, y], [67, y + 32]], 2, O, false); b.line([[67, y], [53, y + 32]], 2, O, false) } b.comb(70, 14, 70, 88, 11, -3, 0, 1, N)
      },
      move(b) { b.rect(4, 4, 60, 32, P); for (let i = 0; i < 9; i++) b.gouge(10 + i * 6, 8, 10 + i * 6, 32, 1, N); b.rect(4, 35, 88, 3.4, N); b.soft('66,36! 66,9! 78,8! 86,12 91,23! 96,26! 96,36!', O); b.poly([[74, 12], [82.4, 12.4], [87.6, 23], [74, 23]], L, 0.2); b.oval(94, 32, 2, 2, L); for (const x of [16, 30, 74, 88]) { b.oval(x, 38, 5.6, 5.6, N); b.oval(x, 38, 2, 2, P) } } },
    { form: 'out', size: [216, 190], more: 180, from: [0, 0, -20], to: [0, 0, 38], around: [172, 112],
      still(b) {
        b.rect(4, 58, 40, 94, P); for (let i = 0; i < 5; i++) b.gouge(12 + i * 7, 66, 12 + i * 7, 144, 1.4, N); b.rect(4, 150, 118, 7, N)
        b.soft('46,152! 46,66! 82,62! 100,72 112,104! 124,110! 124,152!', O); b.poly([[68, 72], [88, 72], [103, 102], [68, 102]], L, 0.3); b.oval(80, 88, 6, 7, K); b.poly([[70, 102], [73, 95], [80, 93], [88, 95], [91, 102]], K); b.poly([[70, 83.6], [92, 83.6], [86, 83], [84, 77], [75, 77], [74, 83]], K, 0.2); b.gouge(56, 74, 56, 144, 1.6, N); b.oval(119, 134, 4.4, 4.4, L); b.comb(98, 114, 98, 146, 5, 14, 0, 1.4, N)
        for (const x of [24, 98]) { b.oval(x, 164, 14, 14, N); b.oval(x, 164, 5, 5, P) }
        b.rect(164, 104, 14, 74, N); b.rect(184, 78, 64, 100, N, 0.5); b.rect(180, 72, 74, 8, P); b.rect(190, 88, 40, 34, L); b.oval(204, 104, 5.4, 6.2, K); b.soft('192,122! 194,113 204,110 214,113 216,122!', K); b.comb(188, 130, 188, 172, 6, 13, 0, 1.2); b.comb(244, 88, 244, 172, 8, -10, 0, 1.2)
        // one that is through already
        b.rect(280, 58, 118, 94, P); for (let i = 0; i < 15; i++) b.gouge(288 + i * 7.4, 66, 288 + i * 7.4, 144, 1.4, N); b.rect(276, 150, 122, 7, N); b.rect(274, 138, 7, 10, O); for (const x of [304, 336]) { b.oval(x, 164, 14, 14, N); b.oval(x, 164, 5, 5, P) }
        slab(b, 2, 177, 396, 10)
      },
      move(b) { b.at(172, 112, 1, q => { q.rect(-116, -4.4, 134, 9, P, 0.4); for (let i = 0; i < 6; i++) q.poly([[-112 + i * 20, -4.4], [-102 + i * 20, -4.4], [-106 + i * 20, 4.6], [-116 + i * 20, 4.6]], O, 0.2); q.rect(10, -10, 14, 20, N); q.oval(0, 0, 4.4, 4.4, O) }, { turn: 14 }) } },
    { form: 'end', size: [236, 118], from: [0, 30, 0], to: [0, -4, 0], behind: true,
      still(b) {
        b.line('0,70 30,56 63,14! 90,46 150,64', 2.4, N); b.rect(134, 32, 102, 66, P); b.rect(140, 40, 54, 58, N); for (let i = 0; i < 5; i++) b.gouge(202 + i * 7, 40, 202 + i * 7, 90, 1.5, N); b.rect(128, 97, 108, 6, N); b.oval(214, 105, 13, 13, N); b.oval(214, 105, 4.6, 4.6, P)
        b.poly([[134, 97], [134, 102], [96, 118], [88, 118]], O, 0.3); crate(b, 166, 70, 28, 27, O); b.at(151, 97, 1.02, q => sitting(q, { k: O, hat: 'toque', scarf: P }), { flip: true }); b.rect(145, 80, 20, 17, P); b.gouge(148, 88, 162, 88, 1.3, N)
        b.rect(52, 16, 5, 102, O); b.rect(70, 16, 5, 102, O); b.rect(49, 11, 29, 6, P); for (const y of [24, 66]) { b.line([[55, y], [72, y + 34]], 2, O, false); b.line([[72, y], [55, y + 34]], 2, O, false) }
      },
      move(b) { b.oval(104, 40, 26, 26, O); b.dots('~104,14 130,40 104,66 78,40', 5, 0.3, 3, N) } },
  ],

  crane: [
    { form: 'tall', size: [132, 300], from: [0, -10, -3], to: [0, 7, 3], around: [66, 0],
      still(b) {
        b.line('66,0 66,30', 2, N, false)
        slab(b, 0, 290, 132, 10); b.poly([[24, 291], [28, 280], [104, 280], [108, 291]], P, 0.4); for (let i = 0; i < 6; i++) b.gouge(34 + i * 12, 285, 42 + i * 12, 285, 1, N)
        b.at(16, 290, 0.92, q => { walking(q, { k: N, hat: 'toque', arm: '14,-50', step: 3 }); q.line('-2,-40 -10,-50 -12,-60', 4, N) }); b.at(114, 290, 0.92, q => { walking(q, { k: O, hat: 'brim', scarf: P, arm: '14,-50', step: 3 }) }, { flip: true })
      },
      move(b) { b.line('66,0 66,64', 2, N, false); b.oval(66, 68, 5, 5, O); b.line('66,70 47,107', 1.6, N, false); b.line('66,70 99,109', 1.6, N, false); house(b, 14, 196, 1.28, { door: N }); b.poly([[18, 195], [114, 195], [104, 204], [86, 201], [66, 206], [44, 201], [28, 204]], N) } },
    { form: 'band', size: [92, 86], side: 'right', run: [142, 66],
      still(b) { house(b, 4, 86, 1) },
      move(b) {
        b.at(22, 65, 0.98, q => walking(q, { k: N, hat: 'toque', arm: '14,-30', step: 7 })); b.at(118, 65, 0.98, q => walking(q, { k: P, hat: 'brim', arm: '-13,-30', step: 7 }))
        b.soft('32,42! 32,22 38,17 44,20 46,26! 92,26! 94,20 100,17 106,22 106,42!', O); b.soft('46,27! 48,12 92,12 94,27!', O); b.gouge(70, 14, 70, 30, 1.6, N); b.gouge(48, 32, 92, 32, 1.6, N); b.rect(36, 41, 4, 6, N); b.rect(98, 41, 4, 6, N); shadeOf(b, [[72, 14], [94, 14], [94, 42], [72, 42]])
      } },
    { form: 'end', size: [236, 118], from: [0, 14, 0], to: [6, -12, 0], behind: true,
      still(b) { house(b, 126, 118, 1.08); b.rect(100, 101, 50, 17, N); b.rect(97, 98, 54, 4.6, P); b.at(118, 118, 1.12, q => sitting(q, { k: N, hat: 'hair', scarf: O }), { flip: true }); b.rect(24, 74, 3, 44, N, 0.2); b.poly([[14, 60], [40, 60], [40, 78], [14, 78]], O); b.gouge(18, 69, 36, 69, 1.6) },
      move(b) { steam(b, 188, 29, 0.9); steam(b, 172, 14, 0.5) } },
  ],

  ladder: [
    { form: 'out', size: [198, 212], from: [0, 0, -40], to: [0, 0, 30], around: [77, 118],
      still(b) {
        slab(b, 2, 203, 186, 9); const at = (y, s) => 112 + (204 - y) * 0.3 + s * 21
        for (const s of [-1, 1]) b.line([[at(203, s), 203], [at(2, s), 2]], 6, O, false); for (let i = 0; i < 9; i++) if (i < 5 || i === 8) { const y = 16 + i * 21; b.line([[at(y, -1), y], [at(y, 1), y]], 5, i === 8 ? N : O, false) }
        const y = 121; b.line([[at(y, -1) - 7, y], [at(y, 1) + 7, y]], 6.4, L, false)
        for (const [x, v, t] of [[22, 200, 8], [168, 200, -14]]) b.at(x, v, 1, q => q.rect(-15, -2.6, 30, 5, O, 0.4), { turn: t })
        b.at(50, 203, 1.3, q => { walking(q, { k: P, hat: 'toque', arm: '12,-47 20,-62', step: 5 }); q.soft('-6,-43! -15,-42 -18,-32 -16,-20 -8,-19!', N); q.gouge(-15, -32, -8, -32, 1.2, P) }); b.oval(77, 121, 4, 4, P)
      },
      move(b) { b.at(77, 118, 1, q => { q.rect(-2.2, -34, 4.4, 40, N, 0.3); q.poly([[-7, -42], [12, -42], [14, -38], [12, -32], [-7, -32]], O, 0.3); q.poly([[-7, -40], [-15, -36], [-7, -33]], O, 0.2) }, { turn: 44 }) } },
    { form: 'tall', size: [104, 300], from: [0, 24, 0], to: [0, -20, 0],
      still(b) { slab(b, 0, 291, 104, 9); for (const x of [42, 84]) b.line([[x, 291], [x + (x > 50 ? -4 : 4), 4]], 5, O, false); for (let i = 0; i < 16; i++) { const y = 18 + i * 17.4, d = (291 - y) / 72; b.line([[42 + d, y], [84 - d, y]], 4.4, i === 9 ? L : O, false) } },
      move(b) { b.at(58, 188, 1.26, q => climbing(q, { k: P, hat: 'toque', scarf: null, pack: N })) } },
    { form: 'end', size: [236, 118], from: [-1.2, 10, 0], to: [2.6, -24, 0],
      still(b) {
        b.rect(168, 0, 68, 118, N, 0.6); b.rect(186, 14, 34, 40, P); b.rect(189, 17, 28, 37, L); b.rect(183, 53, 40, 5, P); b.comb(173, 66, 173, 112, 5, 13, 0, 1.2); b.comb(231, 66, 231, 112, 5, -12, 0, 1.2)
        const at = (y, s) => 134 + (118 - y) * 0.3 + s * 10; for (const s of [-1, 1]) b.line([[at(117, s), 117], [at(4, s), 4]], 3.8, O, false); for (let i = 0; i < 9; i++) { const y = 12 + i * 12; b.line([[at(y, -1), y], [at(y, 1), y]], 3.2, i > 5 ? N : O, false) }
        b.at(82, 118, 1.12, q => sitting(q, { k: N, hat: 'brim' }), { flip: true }); b.rect(68, 101, 30, 17, O); b.gouge(72, 109, 94, 109, 1.4, N); b.at(26, 116, 0.8, q => q.rect(-15, -2.6, 30, 5, O, 0.4), { turn: -7 })
      },
      move(b) { b.at(137, 98, 0.86, q => climbing(q, { k: P, hat: 'toque', scarf: null, pack: O })) } },
  ],

  island: [
    { form: 'band', ground: 'sea', size: [108, 80], side: 'left', run: [78, 48],
      still(b) {
        b.soft('0,80! 6,62 22,56 60,54 88,58 102,68 108,80!', O); shadeOf(b, '~40,80! 44,58 88,58 104,70 108,80!'); b.rect(26, 26, 52, 32, P); b.rect(23, 23, 58, 4.4, N); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) b.rect(31 + i * 11.4, 31 + k * 11, 7.6, 6.6, (i + k * 2) % 3 ? L : N, 0.2)
        b.rect(78, 36, 14, 24, N); b.rect(82, 41, 6, 5, L, 0.2); for (const [x, y] of [[34, 6], [50, 1]]) { b.rect(x, y, 7, 22, O); b.rect(x, y + 4, 7, 3.4, P, 0.2) }
      },
      move(b) { b.poly([[2, 30], [76, 30], [66, 48], [11, 48]], O); b.rect(2, 28, 74, 3.6, P, 0.3); b.rect(12, 11, 16, 18, P); b.rect(15.6, 14.6, 8, 6, L, 0.2); b.rect(15, 2, 7, 9, N); b.rect(38, 9, 25, 20, N); b.rect(43, 14, 15, 10, P, 0.2); for (let i = 0; i < 4; i++) { b.rect(41 + i * 5.6, 5.4, 2.6, 4, N, 0.1); b.rect(41 + i * 5.6, 28, 2.6, 3, N, 0.1) } } },
    { form: 'out', size: [212, 206], more: 180, from: [0, 18, 0], to: [0, -12, 0], behind: true, clip: [46, 0, 0, 0],
      still(b) {
        b.poly([[0, 176], [212, 172], [398, 175], [398, 206], [0, 206]], N, 0.9); for (let i = 0; i < 38; i++) { const x = 4 + b.r() * 184 + (i > 19 ? 186 : 0), y = 181 + (i % 4) * 6; b.gouge(x, y, x + 10 + b.r() * 12, y + b.j(0.6), 1.7) }
        b.soft('84,177! 88,150 98,140 104,118 134,112 212,110 262,113 284,124 292,146 306,156 312,177!', O); shadeOf(b, '~120,177! 128,126 212,120 268,124 284,150 312,177!'); b.comb(94, 160, 122, 172, 5, 14, 3, 1.8, N)
        b.rect(144, 62, 102, 50, P); b.rect(140, 58, 110, 6, N); for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) b.rect(152 + i * 15, 70 + k * 18, 10, 11, (i + k * 2) % 3 ? L : N, 0.2); for (const [x, y] of [[156, 26], [178, 18]]) { b.rect(x, y, 11, 34, O); b.rect(x, y + 6, 11, 5, P, 0.2) }
        b.at(116, 115, 1.2, q => { sitting(q, { k: N, hat: 'toque', read: false }); q.line('0,-38 9,-31 17,-33', 4, N) }, { flip: true }); b.line('96,76 60,52 34,46', 2.6, O); b.oval(96, 76, 3, 3, N)
        b.at(306, 177, 0.84, q => { q.poly([[28, -17], [28, -65], [62, -19]], P); q.poly([[24, -19], [24, -53], [4, -21]], O); q.poly([[0, -14], [72, -14], [60, 0], [12, 0]], P); q.line('12,-7 64,-7', 1.4, N, false) })
      },
      move(b) { b.line('35,0 35,122', 1.2, N, false); b.rect(22, 122, 26, 26, N); b.rect(28, 128, 14, 14, L, 0.2); for (let i = 0; i < 4; i++) { b.rect(24.4 + i * 6, 117, 3, 5, N, 0.1); b.rect(24.4 + i * 6, 148, 3, 5, N, 0.1); b.rect(17, 124.4 + i * 6, 5, 3, N, 0.1); b.rect(48, 124.4 + i * 6, 5, 3, N, 0.1) } } },
    { form: 'end', size: [236, 118], fades: true, behind: true,
      still(b) {
        b.soft('30,118! 60,106 120,100 190,98 236,104! 236,118!', O); shadeOf(b, '~120,118! 130,101 200,99 236,104! 236,118!'); b.poly([[190, 100], [196, 30], [220, 30], [226, 100]], P); b.poly([[194.6, 46], [221.4, 46], [222.6, 62], [193.2, 62]], O); b.poly([[192, 78], [224, 78], [225.4, 92], [190.8, 92]], O); b.rect(192, 26, 32, 5, N); b.rect(198, 10, 20, 16, L); b.rect(207, 10, 2, 16, K, 0.1); b.poly([[195, 11], [221, 11], [208, 0]], N)
        b.at(112, 104, 1.1, q => sitting(q, { k: P, hat: 'toque' }), { flip: true }); b.rect(98, 87, 30, 17, N); b.rect(104, 91, 17, 9, P, 0.2)
        b.poly([[0, 108], [56, 104], [50, 118], [6, 118]], N, 0.6); b.line('4,110 54,106', 1.6, P, false); b.line('28,104 40,72', 2, N, false)
      },
      move(b) { b.dots('200,18 200,12 40,-18 -10,10 -10,58 40,54', 6.4, 2.4, 3.4, L) } },
  ],

  clock: [
    { form: 'out', size: [208, 222], from: [0, 0, 13], to: [0, 0, -13], around: [116, 92],
      still(b) {
        b.oval(116, 92, 90, 90, N); b.oval(116, 92, 81, 81, P); b.dots(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * Math.PI * 2; return [116 + Math.cos(a) * 81, 92 + Math.sin(a) * 81] }), 5.4, -1.8, 2.9, N)
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, k = i % 3 ? 0 : 6; b.at(116 + Math.cos(a) * 68, 92 + Math.sin(a) * 68, 1, q => q.rect(-5 - k, -2.4 - k * 0.3, 12 + k, 4.8 + k * 0.6, N, 0.3), { turn: a * 180 / Math.PI }) }
        b.at(116, 92, 1, q => q.poly([[-4.4, 9], [4.4, 9], [3.2, -42], [0, -48], [-3.2, -42]], N, 0.3), { turn: -52 }); b.comb(35, 66, 34, 116, 6, -5, 0, 1.4); b.comb(198, 66, 200, 116, 6, 5, 0, 1.4)
      },
      move(b) {
        b.at(116, 92, 1, q => q.poly([[-5, 14], [5, 14], [4, -76], [0, -84], [-4, -76]], O, 0.3), { turn: 118 }); b.oval(116, 92, 8, 8, O); b.oval(116, 92, 3, 3, P)
        // hanging on to it
        b.at(174, 190, 1.16, q => { climbing(q, { k: P, hat: 'toque' }) }, { flip: true })
      } },
    { form: 'band', size: [64, 86], side: 'left', run: [122, 76],
      still(b) { b.rect(8, 30, 46, 56, N, 0.5); b.poly([[2, 32], [31, 2], [60, 32]], O); b.oval(31, 46, 14, 14, P); b.line('31,46 31,37', 2, N, false); b.line('31,46 38,49', 2, O, false); b.rect(4, 29, 54, 4, P); b.rect(23, 66, 16, 20, L); b.comb(12, 68, 12, 82, 3, 7, 0, 1) },
      move(b) {
        b.at(28, 75, 1.02, q => pushing(q, { k: P }))
        const tooth = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2, r = i % 4 < 2 ? 36 : 29; return [84 + Math.cos(a) * r, 39 + Math.sin(a) * r] }); b.holed(tooth, ['~' + Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `${84 + Math.cos(a) * 10},${39 + Math.sin(a) * 10}` }).join(' ')], O); shadeOf(b, [[84, 12], [112, 20], [118, 40], [110, 64], [84, 72], [92, 40]])
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.oval(84 + Math.cos(a) * 19, 39 + Math.sin(a) * 19, 4.4, 4.4, P) }
      } },
    { form: 'end', size: [236, 118], from: [0, 0, -13], to: [0, 0, 13], around: [176, 40],
      still(b) {
        b.poly([[136, 118], [146, 102], [156, 108], [148, 118]], N); b.poly([[216, 118], [206, 102], [196, 108], [204, 118]], N); b.oval(176, 72, 45, 45, O); b.oval(176, 72, 36, 36, P); b.dots(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [176 + Math.cos(a) * 36, 72 + Math.sin(a) * 36] }), 5, -1.6, 2, N)
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.at(176 + Math.cos(a) * 30, 72 + Math.sin(a) * 30, 1, q => q.rect(-3, -1.2, i % 3 ? 4 : 7, 2.6, N, 0.2), { turn: a * 180 / Math.PI }) }
        // seven o'clock, when it comes
        b.at(176, 72, 1, q => q.poly([[-2.4, 4], [2.4, 4], [1.8, -17], [-1.8, -17]], N, 0.2), { turn: 210 }); b.at(176, 72, 1, q => q.poly([[-1.8, 4], [1.8, 4], [1.2, -26], [-1.2, -26]], N, 0.2)); b.oval(176, 72, 3.4, 3.4, O)
        for (const s of [-1, 1]) b.at(176 + s * 27, 29, 1, q => { q.soft('-16,4! -14,-7 0,-13 14,-7 16,4!', N); q.gouge(-9, -3, -3, -8, 1.8) }, { turn: s * 32 })
        b.at(96, 118, 1.12, q => sitting(q, { k: N, hat: 'toque' }), { flip: true }); book(b, 78, 101, 36, 17, O)
      },
      move(b) { b.rect(174.6, 16, 2.8, 14, N, 0.2); b.rect(169, 9, 14, 8, N, 0.3) } },
  ],

  tap: [
    { form: 'tall', size: [126, 300], from: [0, -13, 0], to: [0, 33, 0],
      still(b) {
        b.rect(112, 0, 12, 104, N); b.soft('114,34! 82,32 52,36 34,54 30,82! 60,82! 62,68 74,62 114,64!', P); b.rect(104, 26, 9, 46, O); b.poly([[25, 79], [65, 79], [63, 91], [27, 91]], O); b.poly([[72, 36], [75, 20], [96, 20], [99, 36]], P); b.rect(81, 8, 8, 13, N); b.poly([[52, 3], [118, 3], [118, 11], [52, 11]], O); b.oval(52, 7, 6.4, 6.4, O); b.oval(85, 7, 7.4, 7.4, P)
        b.comb(56, 46, 40, 74, 7, 12, 6, 1.8, N); b.comb(72, 56, 104, 58, 7, -2, -11, 1.8, N); b.gouge(66, 40, 104, 40, 1.8, N)
        slab(b, 0, 290, 126, 10); pail(b, 45, 290, 2.1); b.soft('18,248 30,243 46,246 62,242 72,248 60,253 30,253', P); b.at(104, 290, 0.9, q => reading(q, { k: O, hat: 'brim', scarf: P }), { flip: true })
      },
      move(b) { b.soft('45,97! 54,113 57,125 45,134 33,125 36,113', P); b.gouge(39, 119, 43, 129, 2, N) } },
    { form: 'band', size: [72, 84], side: 'left', run: [96, 72],
      still(b) { b.rect(0, 0, 14, 84, N); b.comb(2, 8, 2, 78, 7, 8, 0, 1.1); b.soft('14,18! 34,17 48,22 54,38! 41,38! 38,31 32,31 14,32!', P); b.rect(13, 13, 5, 24, O); b.rect(38, 37, 19, 6, O); b.rect(26, 7, 5, 11, N); b.rect(16, 3, 25, 5, O); b.soft('47,47! 51,54 52,58 47,62 42,58 43,54', P); b.poly([[22, 66], [72, 66], [68, 84], [26, 84]], N); b.rect(20, 63, 54, 5, P); b.comb(28, 73, 58, 73, 3, 9, 0, 1.2) },
      move(b) { b.at(48, 71, 1.04, q => walking(q, { k: O, hat: 'toque', scarf: P, arm: '5,-28', step: 7 })); b.line('8,34 28,24 62,23 88,34', 3.4, N); b.line('10,34 10,44', 1.2, N, false); b.line('86,34 86,44', 1.2, N, false); pail(b, 10, 62, 0.78, P); pail(b, 86, 62, 0.78, P); for (const [x, y] of [[4, 67], [88, 68], [18, 69]]) b.oval(x, y, 1.6, 2.2, N) } },
    { form: 'end', size: [236, 118], from: [0, -24, 0], to: [0, 24, 0],
      still(b) {
        b.rect(224, 0, 12, 118, N); b.soft('226,16! 196,15 182,18 172,30 170,44! 188,44! 190,36 198,33 226,34!', P); b.rect(219, 10, 6, 31, O); b.rect(166, 42, 26, 7, O); b.rect(200, 5, 6, 12, N); b.rect(188, 0, 32, 6, O); b.comb(200, 28, 218, 29, 4, -1, -7, 1.4, N)
        // what the last drop is for
        b.poly([[162, 102], [196, 102], [192, 118], [166, 118]], O); b.rect(159, 98, 40, 6, N); b.soft('179,99! 176,90 166,86 158,88 164,96 176,99!', N); b.soft('179,99! 182,86 192,80 202,82 196,92 182,98!', N); b.line('179,99 179,84', 2.4, N, false)
        pail(b, 92, 118, 0.8); b.at(92, 118, 1.12, q => sitting(q, { k: N, hat: 'toque' }), { flip: true }); b.poly([[80, 118], [83, 101], [103, 101], [106, 118]], P); b.gouge(86, 108, 100, 108, 1.3, N); b.gouge(86, 113, 102, 113, 1.3, N)
      },
      move(b) { b.soft('179,52! 184,61 185,67 179,72 173,67 174,61', P); b.gouge(176, 63, 178, 69, 1.2, N) } },
  ],

  coaster: [
    { form: 'out', size: [218, 214], more: 180, from: [12, -15.6, 0], to: [-13, 16.9, 0],
      still(b) {
        const rail = [[4, 206], [40, 196], [64, 176], [92, 138], [136, 76], [162, 40], [184, 24], [218, 20], [240, 24], [262, 44], [288, 88], [312, 122], [338, 134], [364, 122], [400, 84]], y = x => { for (let i = 1; i < rail.length; i++) if (x <= rail[i][0]) { const [a, c] = [rail[i - 1], rail[i]]; return a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0]) } return 20 }
        for (let x = 24; x < 398; x += 24) { b.line([[x, y(x) + 3], [x, 212]], 3.2, N, false); for (let k = Math.max(y(x), y(x + 24)) + 8; k < 196; k += 27) { const e = Math.min(206, k + 25); b.line([[x, k], [x + 24, e]], 1.6, N, false); b.line([[x + 24, k], [x, e]], 1.6, N, false); b.line([[x, k], [x + 24, k]], 1.9, N, false) } }
        b.line(rail, 9, N); b.line(rail.map(([x, v]) => [x - 0.6, v - 1.6]), 4, O); slab(b, 0, 205, 398, 9)
      },
      move(b) {
        const car = (x, y, turn, c, h) => b.at(x, y, 1.16, q => {
          q.soft('-7,-8! -6.4,-17 0,-20 6.4,-17 7,-8!', c); q.line('-4,-16 -10,-24 -10.6,-34', 3.4, c); q.line('4,-16 10,-24 11.4,-34', 3.4, c); q.oval(0, -25, 4.8, 5.4, c === P ? N : P); q.soft('-5.2,-26! -4,-31.6 0,-33 4.4,-31.4 5.2,-26!', h)
          q.soft('-14,-12! 13,-12! 16,-7 14,-1 -13,-1 -16,-7', O); q.gouge(-11, -6.6, 11, -6.6, 1.6, P); q.oval(-7, 0, 2.8, 2.8, N); q.oval(7, 0, 2.8, 2.8, N)
        }, { turn })
        car(142, 63, -54.6, P, O); car(119, 95.5, -54.6, N, O); car(96, 128, -54.6, P, N)
      } },
    { form: 'band', size: [84, 82], side: 'right', run: [154, 56],
      still(b) { b.rect(8, 14, 6, 68, O); b.rect(70, 14, 6, 68, O); b.soft('4,20! 10,6 42,1 74,6 80,20!', O); for (let i = 0; i < 4; i++) b.rect(14 + i * 15, 6, 7, 13, P, 0.4); for (const x of [8, 70]) for (let i = 0; i < 4; i++) b.rect(x, 28 + i * 14, 6, 5, P, 0.2); b.oval(26, 26, 2.4, 2.4, L); b.oval(42, 27, 2.4, 2.4, L); b.oval(58, 26, 2.4, 2.4, L); b.rect(30, 60, 24, 22, N); b.rect(27, 56, 30, 5, P) },
      move(b) { [[24, N, O], [72, P, N], [120, N, O]].forEach(([x, c, h], i) => b.at(x, 52, 1.2, q => { q.soft('-7,-8! -6.4,-17 0,-20 6.4,-17 7,-8!', c); if (i !== 1) { q.line('-4,-16 -10,-24 -10.6,-34', 3.4, c); q.line('4,-16 10,-24 11.4,-34', 3.4, c) } else q.line('3,-16 12,-13 14,-10', 3.4, c); q.oval(0, -25, 4.8, 5.4, c === P ? N : P); if (i !== 0) q.soft('-5.2,-26! -4,-31.6 0,-33 4.4,-31.4 5.2,-26!', h); q.soft('-14,-12! 13,-12! 16,-7 14,-1 -13,-1 -16,-7', O); q.gouge(-11, -6.6, 11, -6.6, 1.6, P); q.oval(-7, 0, 2.8, 2.8, N); q.oval(7, 0, 2.8, 2.8, N); q.rect(15, -5, 11, 2.4, N, 0.2) })); b.at(6, 8, 0.9, q => q.soft('-5.2,4! -4,-1.6 0,-3 4.4,-1.4 5.2,4!', O), { turn: -30 }) } },
    { form: 'end', size: [236, 118], from: [-6, -16, -40], to: [3, 9, 30], around: [54, 24],
      still(b) {
        b.rect(94, 98, 58, 5, O); b.rect(100, 103, 4, 15, N); b.rect(142, 103, 4, 15, N); b.at(128, 118, 1.12, q => sitting(q, { k: N, hat: null }), { flip: true })
        b.at(192, 113, 1.7, q => { q.soft('-14,-12! 13,-12! 16,-7 14,-1 -13,-1 -16,-7', O); q.gouge(-11, -6.6, 11, -6.6, 1.6, P); q.oval(-7, 0, 2.8, 2.8, N); q.oval(7, 0, 2.8, 2.8, N) }); shadeOf(b, [[194, 94], [216, 94], [216, 110], [194, 110]])
        b.at(196, 104, 1.5, q => { q.soft('-7,-8! -6.4,-17 0,-20 6.4,-17 7,-8!', P); q.oval(-3, -24, 4.8, 5.2, N); q.soft('-8.6,-24! -9,-30 -4.6,-32.4 0.4,-31.4 2,-26.6!', O); q.line('-4,-15 -13,-11 -14,-6', 3.4, P) })
      },
      move(b) { b.at(54, 24, 1.7, q => { q.soft('-5.6,3! -5,-4 0,-7 4.6,-4.6 5.6,2!', O); q.oval(-0.6, -8, 2, 2, P); q.gouge(-4, 0, 4, -0.6, 1, N) }, { turn: -18 }) } },
  ],

  factory: [
    { form: 'band', size: [98, 88], side: 'left', run: [214, 70],
      still(b) { b.rect(4, 44, 90, 44, N, 0.5); for (let i = 0; i < 2; i++) { b.poly([[4 + i * 32, 45], [4 + i * 32, 24], [36 + i * 32, 45]], N); b.poly([[8 + i * 32, 43], [8 + i * 32, 31], [26 + i * 32, 43]], L, 0.3) } b.poly([[74, 45], [75.6, 4], [87.4, 4], [89, 45]], O); b.rect(75, 10, 13, 5, P, 0.2); b.comb(85, 18, 86, 42, 4, -7, 0, 1.2, N); b.rect(0, 44, 98, 4, P); b.rect(50, 55, 28, 33, L); b.rect(12, 56, 12, 9, L); b.rect(29, 56, 12, 9, L); b.comb(10, 72, 10, 84, 3, 22, 0, 1.2) },
      move(b) { [[24, N, 'toque', O], [66, O, 'hood', P], [108, P, 'brim', O], [150, N, 'hair', O], [188, P, 'toque', O]].forEach(([x, k, hat, scarf], i) => b.at(x, 69, 1.02 + (i % 2) * 0.04, q => { walking(q, { k, hat, scarf, arm: i === 2 ? '9,-22' : '10,-26', step: 7 + i % 3 }); if (i === 2) bag(q, 12, -8, 0.7, N) })) } },
    { form: 'out', size: [184, 212], from: [0, 0, 18], to: [0, 0, -16], around: [120, 148],
      still(b) {
        b.rect(84, 4, 96, 160, N, 0.6); b.rect(79, 0, 103, 6, P); b.comb(90, 16, 90, 154, 10, 9, 0, 1.4); b.comb(174, 16, 174, 154, 10, -9, 0, 1.4); for (const y of [64, 130]) { b.rect(104, y, 32, 32, P); b.rect(108, y + 4, 24, 24, O, 0.3) } b.rect(112, 60, 5, 20, N); b.rect(123, 60, 5, 20, N); b.poly([[122, 14], [108, 34], [118, 34], [112, 52], [130, 28], [120, 28], [128, 14]], L, 0.2)
        for (const [x, y] of [[156, 40], [156, 62], [156, 84]]) { b.oval(x, y, 7, 7, P); b.oval(x, y, 4.6, 4.6, y > 70 ? O : L) } b.line('120,152 120,178 146,186 146,204', 4, N)
        slab(b, 2, 203, 180, 9); b.at(48, 203, 1.42, q => { walking(q, { k: P, hat: 'toque', arm: '11,-48 20,-65', step: 6 }) })
      },
      move(b) { b.at(120, 148, 1, q => { q.rect(-5, -58, 10, 62, L, 0.4); q.rect(-19, -70, 38, 12, O, 0.5); q.oval(0, 0, 8, 8, P); q.oval(0, 0, 3.6, 3.6, K) }, { turn: -44 }) } },
    { form: 'end', size: [236, 118], from: [10, 0, 0], to: [-5, 0, 0],
      still(b) {
        // lunch on the beam
        b.rect(4, 100, 230, 18, O, 0.6); b.rect(4, 100, 230, 4, N, 0.3); b.rect(4, 114, 230, 4, N, 0.3); shadeOf(b, [[150, 104], [234, 104], [234, 114], [150, 114]]); for (let i = 0; i < 14; i++) b.oval(14 + i * 16, 109, 1.6, 1.6, N)
        b.line('206,0 206,100', 2, N, false); b.oval(206, 98, 4, 4, N)
        ;[[92, N, 'toque', O, true], [140, P, 'brim', O, false], [186, O, 'toque', P, false]].forEach(([x, k, hat, scarf, read]) => b.at(x, 117, 1.12, q => sitting(q, { k, hat, scarf, read }), { flip: true }))
        b.rect(106, 84, 18, 16, N); b.line('110,84 115,78 120,84', 1.6, N)
      },
      move(b) { pigeon(b, 32, 100, 1.1, { flip: true }) } },
  ],

  // For an issue whose words ask for no picture: the one who brings the paper.
  street: [
    { form: 'out', size: [206, 190], from: [-20, 9, -60], to: [9, 6, 40], around: [92, 62],
      still(b) {
        house(b, 104, 181, 1.18); b.rect(130, 177, 40, 5, P); slab(b, 2, 180, 204, 10); lamp(b, 84, 181, 74)
        b.at(34, 181, 1.24, q => { walking(q, { k: N, hat: 'toque', arm: '13,-50 23,-54', step: 9 }); q.soft('-10,-24! -8,-32 6,-32 9,-22! 7,-13 -9,-13', O); q.line('-6,-30 4,-44', 2.4, O, false); q.poly([[-7, -32], [-4, -40], [1, -38], [2, -32]], P, 0.3) })
      },
      move(b) { b.at(92, 62, 1.3, q => { q.rect(-11, -4.6, 22, 9.2, P, 0.4); q.rect(-2.4, -4.6, 4.6, 9.2, O, 0.2); q.gouge(-9, -1, -4, -1, 0.9, N); q.gouge(4, 1, 9, 1, 0.9, N) }, { turn: -20 }) } },
    { form: 'band', size: [190, 60], side: 'right', run: [74, 72],
      still(b) { b.at(2, 60, 1.08, q => roofs(q, 0, 0, 5, [0, 3])) },
      move(b) { b.at(32, 71, 1.05, q => { walking(q, { k: N, hat: 'toque', arm: '9,-26', step: 9 }); q.soft('-10,-24! -8,-32 6,-32 9,-22! 7,-13 -9,-13', O); q.line('-6,-30 4,-44', 2.4, O, false); q.poly([[-7, -32], [-4, -40], [1, -38], [2, -32]], P, 0.3) }) } },
    { form: 'end', size: [236, 118], from: [-10, 0, 0], to: [6, 0, 0],
      still(b) { house(b, 122, 106, 1.24); b.rect(108, 104, 128, 14, N); b.rect(104, 101, 132, 4.6, P); b.at(116, 118, 1.12, q => sitting(q, { k: O, hat: 'hair', scarf: P }), { flip: true }); lamp(b, 22, 118, 78) },
      move(b) { pigeon(b, 56, 117, 1.1) } },
  ],
}
