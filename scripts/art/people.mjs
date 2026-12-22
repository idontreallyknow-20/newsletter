import { L, N, O, P } from './cut.mjs'

// Everyone is 60 tall, stands on 0 and faces right. `k` is the colour of the coat.
const other = k => (k === N ? P : N)

const head = (b, x, y, k, hat) => {
  b.soft(`${x - 4},${y + 5} ${x - 4.6},${y - 1} ${x - 2},${y - 5.5} ${x + 2.6},${y - 5.2} ${x + 4.6},${y - 1.5} ${x + 6},${y + 1}! ${x + 4.4},${y + 1.8} ${x + 4},${y + 4.6} ${x + 1},${y + 6}`, k === O ? N : k)
  if (hat === 'toque') { b.soft(`${x - 5.2},${y - 1}! ${x - 4.6},${y - 6} ${x},${y - 9} ${x + 4},${y - 6.6} ${x + 5},${y - 2}!`, O); b.oval(x - 0.8, y - 10, 2, 2, P) }
  if (hat === 'brim') { b.poly([[x - 7.5, y - 2], [x + 8, y - 3.4], [x + 8, y - 5], [x + 4.4, y - 5], [x + 3.4, y - 10], [x - 3.6, y - 9.4], [x - 4.4, y - 4.4], [x - 7.6, y - 3.6]], k === N ? N : O, 0.2) }
  if (hat === 'hood') b.soft(`${x - 6.5},${y + 7} ${x - 7},${y - 3} ${x - 2},${y - 8.4} ${x + 3.6},${y - 6.4}! ${x + 1.4},${y} ${x + 3},${y + 7}!`, k)
  if (hat === 'hair') b.soft(`${x - 6.5},${y + 9}! ${x - 6.4},${y - 3} ${x - 1},${y - 7.6} ${x + 4.6},${y - 4}! ${x},${y - 1} ${x - 1.6},${y + 8}!`, k === P ? N : P)
}
const legs = (b, k, step = 5) => {
  b.poly([[-5, -16], [1, -16], [0 - step * 0.4, -3], [-step - 0.6, -1.4], [-step - 4.6, -2.2]], k)
  b.poly([[0, -16], [6.4, -16], [step + 3.4, -2], [step - 0.4, -2]], k)
  b.poly([[-step - 5, -3], [-step + 0.4, -3], [-step + 2.6, 0], [-step - 5.2, 0]], k, 0.2)
  b.poly([[step - 1, -3], [step + 4, -3], [step + 7, -0.6], [step + 7, 0], [step - 1.2, 0]], k, 0.2)
}

/** Waiting in a long coat, hands in the pockets. */
export function waiting(b, { k = N, hat = 'toque', scarf = O, bag = false } = {}) {
  const c = other(k)
  legs(b, k === O ? N : k, 2.4)
  b.soft('-7,-44 -9.6,-34 -9,-24 -11,-11! 9.6,-12! 8.2,-26 8.8,-36 6,-44 0,-47', k)
  b.comb(7.4, -40, 8.4, -14, 7, -6, 1.5, 0.7, c)
  b.gouge(-3, -40, -4.4, -24, 0.8, c, 1); b.gouge(-4.4, -25, 3, -23, 0.7, c)
  head(b, 0.6, -50, k, hat)
  if (scarf) { b.soft('-5.6,-46 0,-44 6.4,-46.4 6,-42.6 0,-40.6 -6,-42.4', scarf); b.poly([[-5.6, -44], [-2.4, -42], [-4.4, -30], [-8, -31]], scarf, 0.3) }
  if (bag) { b.rect(6, -20, 11, 9, c); b.line('7.6,-20 11,-25 15,-20', 1, c) }
}

/** Walking, one arm forward. `lift` raises it to hold something. */
export function walking(b, { k = N, hat = 'brim', scarf = O, arm = '10,-26', step = 8 } = {}) {
  const c = other(k)
  legs(b, k === O ? N : k, step)
  b.soft('-6,-44 -10,-32 -13.6,-13! -2,-11.4 9,-13.4! 7,-28 7.4,-38 5,-45 0,-46.6', k)
  b.comb(6.4, -38, 7.6, -16, 6, -6, 2, 0.7, c)
  b.line(`2,-41 7,-33 ${arm}`, 4.4, k === O ? N : k)
  head(b, 1.8, -50, k, hat)
  if (scarf) { b.soft('-4.6,-46 1,-44 7,-46 6.4,-42.4 0,-41 -5,-42.4', scarf); b.soft('-4,-45! -10,-46 -17,-42! -15,-39 -9,-41 -4,-41.6!', scarf) }
}

/** Running flat out, one arm up. */
export function running(b, { k = N } = {}) {
  const c = other(k)
  b.poly([[-5, -21], [2, -18], [-9, -9], [-20, -9.4], [-21, -13], [-11, -13.6]], k); b.poly([[-23, -15], [-19.6, -14], [-19.4, -7], [-22, -6.4]], k, 0.2)
  b.poly([[0, -21], [8, -22], [15, -11], [12, -1], [8.4, -2], [9.6, -10]], k); b.poly([[8, -3], [12.4, -3], [17, -0.6], [17, 0.6], [8, 0.4]], k, 0.2)
  b.soft('1,-46 -5,-36 -9,-25 -18,-20! -4,-15.6 9,-18! 8.4,-30 11,-40 8,-46', k)
  b.comb(9.6, -40, 8.6, -21, 6, -7, 1, 0.7, c)
  b.line('6,-42 14,-37 21,-45', 4.2, k); b.line('1,-41 -8,-38 -9,-30', 4.2, k)
  head(b, 8, -51, k, 'toque')
  b.soft('1,-47! 8,-44.6 13,-46.6 12.6,-43 6,-41.6 0,-43.6!', O); b.soft('2,-47! -7,-50 -17,-46! -15,-43 -7,-45 2,-43!', O)
}

/** Seen from behind, both arms up against something. */
export function pushing(b, { k = N, hat = 'toque' } = {}) {
  const c = other(k)
  b.poly([[-8, -20], [0, -17], [-10, -9], [-19, -1], [-23, -2.6], [-15, -12]], k); b.poly([[-1, -19], [7, -20], [6, -9], [4, -1], [0, -1], [1, -10]], k)
  b.poly([[-24, -3.4], [-19, -2], [-18, 0.2], [-25, 0.2]], k, 0.2); b.poly([[-0.6, -3], [4, -3], [7.4, 0], [-0.6, 0]], k, 0.2)
  b.soft('3,-45 -5,-36 -11,-19! 0,-14.4 9,-18! 9,-30 12,-41 8,-46', k)
  b.comb(10, -40, 9, -21, 6, -7, 1.4, 0.7, c)
  b.line('8,-42 17,-41 24,-46', 4.4, k); b.line('8,-37 16,-34 24,-37', 4.4, k)
  head(b, 11, -49, k, hat)
  b.soft('4,-46! 10,-43.6 16,-45 15,-41.6 9,-40 3,-42.4!', O)
}

/** A lamp on a post, with the light it throws. */
export function lamp(b, x, y, h) {
  b.rect(x - 0.9, y - h, 1.8, h, N); b.poly([[x - 5, y - h], [x + 5, y - h], [x + 3, y - h - 8], [x - 3, y - h - 8]], L, 0.2); b.poly([[x - 4.4, y - h - 8], [x + 4.4, y - h - 8], [x, y - h - 12]], N, 0.2)
}

/** The paper, held open. The orange dot is the one in the name. */
export function paper(b, x, y, { k = 1, turn = 0, flip = false } = {}) {
  b.at(x, y, k, q => {
    q.poly([[-13, -9], [-1, -11], [0, 10], [-12, 12]], P, 0.25); q.poly([[-1, -11], [11, -9.4], [11.6, 11], [0, 10]], P, 0.25)
    q.line([[-0.8, -10.4], [0, 9.6]], 0.8, N, false); q.oval(-9, -5.4, 1.9, 1.9, O); q.gouge(-6, -5.8, -2.4, -6.4, 1.5, N)
    for (let i = 0; i < 4; i++) { q.gouge(-11, -1 + i * 3, -2, -2 + i * 3, 0.7, N); q.gouge(1.6, -6 + i * 4, 9.6, -5 + i * 4, 0.7, N) }
  }, { turn, flip })
}

/** Sitting on something 17 high, with the paper. */
export function sitting(b, { k = N, hat = 'toque', scarf = O, read = true } = {}) {
  const c = other(k), leg = k === O ? N : k
  b.poly([[-4, -21], [9, -21], [9, -4], [4, -3], [3, -14]], leg); b.poly([[3.4, -4], [8.6, -4], [12, -0.6], [12, 0], [3, 0]], leg, 0.2)
  b.poly([[-7, -22], [13, -23], [18, -20], [18, -3], [12.6, -3], [12, -16], [-5, -14]], leg); b.poly([[12.4, -4], [18, -4], [22, -0.6], [22, 0], [12, 0]], leg, 0.2)
  b.soft('-9,-14! -12,-26 -8,-40 -1,-46 5,-44 8,-34 8,-22! 11,-16! 2,-13!', k); b.comb(7, -39, 8, -22, 5, -6, 2, 0.7, c); b.gouge(-8, -30, -8, -17, 0.8, c, 1)
  head(b, 1.4, -50, k, hat)
  if (scarf) { b.soft('-5.6,-46 0,-44 6.8,-46.2 6.4,-42.6 0,-40.6 -6,-42.4', scarf); b.poly([[-5.6, -44], [-2.4, -42], [-5.4, -29], [-9, -30]], scarf, 0.3) }
  if (read) { paper(b, 22, -36, { turn: -4 }); b.line('0,-38 6,-29 13,-30', 4, k); b.oval(13.4, -30, 2.2, 2.2, k) }
}

/** On the feet, reading. */
export function reading(b, o = {}) {
  waiting(b, o); paper(b, 19, -39, { turn: -6 }); const k = o.k ?? N; b.line('1,-39 5,-31 11,-33', 4, k === O ? N : k); b.oval(11.4, -33, 2.2, 2.2, k === O ? N : k)
}

/** On the back, with the paper overhead. Feet to the right. */
export function lying(b, { k = N, hat = 'toque', scarf = O } = {}) {
  const c = other(k), leg = k === O ? N : k
  b.poly([[2, -8], [16, -9], [27, -20], [32, -18], [40, -2], [35, 0], [28, -11], [20, 0], [2, 0]], leg); b.poly([[35, -4], [40, -3], [41, -8], [44, -8], [44, 0], [35, 0]], leg, 0.2)
  b.soft('-22,0! -23,-8 -16,-12 -2,-12 8,-9! 9,0!', k); b.comb(-14, -11, 4, -9, 6, 2, 6, 0.7, c)
  b.at(-28, -6, 1, q => head(q, 0, 0, k, hat), { turn: -78 }); if (scarf) b.soft('-22,-12! -18,-13 -17,-6 -18,0 -23,0! -22,-6', scarf)
  paper(b, -10, -31, { turn: 172 }); b.line('-12,-9 -8,-16 -14,-22', 3.8, k); b.line('-10,-9 -2,-15 -4,-22', 3.8, k)
}

/** On something steep: both arms up, one knee up. */
export function climbing(b, { k = N, hat = 'toque', scarf = O, pack = null } = {}) {
  const c = other(k), leg = k === O ? N : k
  b.poly([[-6, -20], [1, -19], [-1, -9], [-4, 0], [-9, 0], [-7, -10]], leg); b.poly([[-9, -3], [-4, -3], [-1, 0], [-1, 1], [-10, 1]], leg, 0.2)
  b.poly([[-2, -21], [6, -23], [13, -17], [11, -8], [6, -8], [7, -14]], leg); b.poly([[5.6, -10], [11, -10], [14.6, -7.4], [14.6, -6.4], [5.4, -6.4]], leg, 0.2)
  b.soft('-7,-44 -10,-32 -11,-18! 0,-15 9,-19! 8,-32 7,-42 2,-46', k); b.comb(7, -40, 8, -22, 5, -6, 1.6, 0.7, c)
  if (pack) { b.soft('-6,-43! -15,-42 -18,-32 -16,-21 -8,-20!', pack); b.gouge(-15, -32, -8, -32, 1.1, pack === N ? P : N) }
  head(b, 1.8, -50, k, hat); if (scarf) b.soft('-4.6,-46 1,-44 7,-46 6.4,-42.4 0,-41 -5,-42.4', scarf)
  b.line('2,-41 9,-50 12,-62', 4.4, leg); b.line('4,-38 13,-42 17,-50', 4.4, leg)
}

/** A bird that walks for crumbs. */
export function pigeon(b, x, y, k = 1, { flip = false, c = N } = {}) {
  b.at(x, y, k, q => { q.soft('-12,-7! -5,-10 1,-10 4,-13 8,-13 9,-10 7,-5 1,-3 -5,-4!', c); q.poly([[8.6, -11.6], [12, -10.4], [8.6, -9.6]], O, 0.1); q.gouge(-6, -7, 2, -7, 1.6, other(c)); q.line('0,-3 0,0 2,0', 0.8, O, false); q.line('3,-4 3,0 5,0', 0.8, O, false); q.oval(6.6, -11, 0.7, 0.7, other(c)) }, { flip })
}
