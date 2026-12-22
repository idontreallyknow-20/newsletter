// The people on the street, cut like lino: flat shapes in the page's two inks,
// with the detail carved out in lines. Yellow is only ever light.
// Everything is a function of the scroll, so it all runs backwards too.
import { FLIGHT, clamp, mix, ramp } from './dawn'
import type { Plan } from './street'

const PAPER = '#E6E8E4', INK = '#101A38', HOT = '#F0431E', LAMP = '#FFCF70'
type P = [number, number]
export interface Rest { x: number; y: number; w: number; h: number }
export interface Shot { p: number; seven: number; light: number; t: number; W: number; top: number; k: number; plan: Plan; rest: Rest; lid: Rest }

const arc = (t: number) => 4 * t * (1 - t)
const step = (v: number, a: number, b: number) => clamp((v - a) / (b - a))
/** A smooth line through poses: [time, ...numbers] rows, in order. */
function pose(t: number, rows: number[][]) {
  let i = 1
  while (i < rows.length - 1 && t > rows[i][0]) i++
  const a = rows[i - 1], b = rows[i], y = rows[i - 2] ?? a, z = rows[i + 1] ?? b, d = b[0] - a[0], e = clamp((t - a[0]) / d), e2 = e * e, e3 = e2 * e
  return a.slice(1).map((v, j) => {
    const w = b[j + 1], m = i > 1 ? ((w - y[j + 1]) / (b[0] - y[0])) * d : 0, n = i < rows.length - 1 ? ((z[j + 1] - v) / (z[0] - a[0])) * d : 0
    return v * (2 * e3 - 3 * e2 + 1) + m * (e3 - 2 * e2 + e) + w * (3 * e2 - 2 * e3) + n * (e3 - e2)
  })
}
/** The arm that throws: hand from the shoulder, lean of the back, tilt of the head. Let go at 0.7. */
const THROW = [[0, 12, 13.5, 13, 0], [0.15, 19, 12, 26, 0.16], [0.29, 0, 21, 12, 0.02], [0.41, -17, 8, -4, -0.12], [0.53, -18, -8, -12, -0.2], [0.6, -16, -12, -10, -0.2], [0.655, 2, -21.4, 6, -0.04], [0.7, 18, -11, 20, 0.08], [0.8, 17, 9, 29, 0.16], [1, 12, 13.5, 13, 0]]

export function company(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!
  let line = 1

  const trace = (pts: number[], close = true) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); if (close) g.closePath() }
  /** A flat shape with a thin ink edge, so it reads against ink and paper both. */
  const cut = (fill: string, pts: number[], edge = line) => { trace(pts); if (edge) { g.lineWidth = edge * 2; g.strokeStyle = INK; g.stroke() } g.fillStyle = fill; g.fill() }
  const carve = (color: string, w: number, pts: number[]) => { trace(pts, false); g.lineWidth = w; g.strokeStyle = color; g.stroke() }
  const disc = (fill: string, x: number, y: number, r: number, edge = 0) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (edge) { g.lineWidth = edge * 2; g.strokeStyle = INK; g.stroke() } g.fillStyle = fill; g.fill() }
  const ring = (color: string, x: number, y: number, r: number, w: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = w; g.strokeStyle = color; g.stroke() }
  /** Two bones between a and b; `side` says which way the joint bends. */
  const joint = (a: P, b: P, l1: number, l2: number, side: number): P => {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy) || 1, l1 + l2 - 0.01)
    const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * side, n = Math.hypot(dx, dy) || 1
    return [a[0] + (dx * m - dy * h) / n, a[1] + (dy * m + dx * h) / n]
  }
  /** A sleeve or a trouser leg: wide at the top, narrow at the end, bent once. */
  const limb = (fill: string, a: P, j: P, b: P, wa: number, wj: number, wb: number) => {
    const n = (p: P, q: P): P => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d] }
    const u = n(a, j), v = n(j, b)
    const parts = (draw: () => void) => {
      trace([a[0] + u[0] * wa, a[1] + u[1] * wa, j[0] + u[0] * wj, j[1] + u[1] * wj, j[0] - u[0] * wj, j[1] - u[1] * wj, a[0] - u[0] * wa, a[1] - u[1] * wa]); draw()
      trace([j[0] + v[0] * wj, j[1] + v[1] * wj, b[0] + v[0] * wb, b[1] + v[1] * wb, b[0] - v[0] * wb, b[1] - v[1] * wb, j[0] - v[0] * wj, j[1] - v[1] * wj]); draw()
      for (const [q, r] of [[a, wa], [j, wj]] as const) { g.beginPath(); g.arc(q[0], q[1], r, 0, 7); draw() }
    }
    g.lineWidth = line * 2; g.strokeStyle = INK; parts(() => g.stroke()); g.fillStyle = fill; parts(() => g.fill())
  }
  const inside = (x: number, y: number, s: number, draw: () => void, turn = 0, flip = 1) => { g.save(); g.translate(x, y); if (turn) g.rotate(turn); g.scale(s * flip, s); draw(); g.restore() }

  // ---- things ----

  /** A rolled paper, `l` long, lying along x. */
  const roll = (l: number, w: number) => {
    cut(PAPER, [-l, -w, l, -w, l, w, -l, w], 0.7); carve(INK, 0.5, [-l * 0.6, -w * 0.3, l * 0.95, -w * 0.3]); carve(HOT, w * 0.7, [-l * 0.05, -w, -l * 0.05, w])
  }

  const cat = (t: number, look: number) => {
    const wag = Math.sin(t * 1.7) * 2.4, blink = t % 5 < 0.25
    g.beginPath(); g.moveTo(-4, -1); g.bezierCurveTo(-9, 2, -8 + wag, 8, -4 + wag * 1.4, 11 + Math.abs(wag) * 0.4); g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = PAPER; g.stroke()
    const body = () => { g.beginPath(); g.moveTo(-6, 0); g.bezierCurveTo(-8, -8, -3, -13, 1, -13.5); g.bezierCurveTo(5, -12, 5.6, -5, 5.6, 0); g.closePath() }
    body(); g.lineWidth = 1.6; g.strokeStyle = INK; g.stroke(); g.fillStyle = PAPER; g.fill()
    for (const y of [-9, -6.4, -3.8]) carve(INK, 0.9, [-5.6 + (y + 9) * -0.25, y, -1.8, y + 0.7])
    carve(INK, 0.7, [2.6, 0, 2.2, -5]); carve(INK, 0.7, [0, -0.2, 0, -1.6])
    const x = 2 + look * 1.2
    cut(PAPER, [x - 4.2, -15.5, x - 4.4, -21.6, x - 1.4, -19.2, x + 1.6, -19.2, x + 4.6, -21.6, x + 4.4, -15.5, x + 2.4, -12.4, x - 2.2, -12.4], 0.8)
    carve(INK, 0.9, [x - 1.2, -19, x - 1, -17.4]); carve(INK, 0.9, [x + 0.9, -19, x + 0.8, -17.4])
    for (const s of [-1.9, 2]) { const ex = x + s + look * 0.8; if (blink) carve(INK, 0.6, [ex - 0.8, -15.8, ex + 0.8, -15.8]); else disc(INK, ex, -15.8, 0.85) }
    disc(HOT, x + 0.1 + look * 0.8, -14.2, 0.6)
  }

  /** The night car, bound for the yard: rounded ends, a band of lit windows. */
  const streetcar = (roll: number) => {
    const L = 58
    carve(PAPER, 0.7, [-8, -37, 10, -50]) // the pole, up to its wire
    const shell = () => { g.beginPath(); g.moveTo(-L, -5); g.lineTo(-L - 1.5, -20); g.quadraticCurveTo(-L, -33, -L + 9, -34); g.lineTo(L - 12, -34); g.quadraticCurveTo(L - 1, -33, L + 2, -20); g.lineTo(L + 2.5, -5); g.closePath() }
    shell(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke(); g.fillStyle = HOT; g.fill()
    g.save(); shell(); g.clip(); g.fillStyle = PAPER; g.fillRect(-L - 4, -36, L * 2 + 8, 5.4); g.fillRect(-L - 4, -17.4, L * 2 + 8, 1.5); g.fillStyle = INK; g.fillRect(-L - 4, -29.8, L * 2 + 8, 12)
    g.fillStyle = LAMP; for (let i = 0; i < 12; i++) if (i !== 9) g.fillRect(-L + 3 + i * 9.4, -28.6, 7.8, 9.6)
    g.fillRect(L - 8, -28.6, 12, 9.6); g.restore()
    // doors, and three people going home
    cut(LAMP, [27, -28.6, 34.6, -28.6, 34.6, -5.5, 27, -5.5], 0.6); carve(INK, 0.8, [30.8, -29, 30.8, -5]); carve(INK, 1.2, [27, -13, 34.6, -13])
    for (const [x, h] of [[-46, 0], [-18, 1.4], [9, 0.4]]) { disc(INK, x, -24.4 - h, 2); cut(INK, [x - 3.2, -18, x - 2.4, -22.4 - h, x + 2.4, -22.4 - h, x + 3.2, -18], 0) }
    carve(PAPER, 0.7, [-20, -35.6, 6, -35.6]); disc(LAMP, L + 1, -12, 1.8, 0.6)
    for (let x = -50; x < 24; x += 6) carve(INK, 0.55, [x, -13.4, x + 3, -8.6])
    for (const x of [-40, -29, 32, 43]) { disc(INK, x, -4.2, 4.6); ring(PAPER, x, -4.2, 3.4, 0.7); inside(x, -4.2, 1, () => { carve(PAPER, 0.7, [-3, 0, 3, 0]); carve(PAPER, 0.7, [0, -3, 0, 3]) }, roll) }
  }

  /** Garbage day. The truck faces left, and the bags go in at the back. */
  const truck = (roll: number, t: number, jaw: number) => {
    cut(PAPER, [-10, -7, -10, -33, 30, -33, 38, -26, 38, -7])
    for (let x = -5; x < 28; x += 6.5) carve(INK, 0.8, [x, -31, x, -9])
    carve(INK, 0.9, [-10, -20, 30, -20])
    inside(33, -24, 1, () => cut(INK, [0, 0, 7, 1, 7, 14, 1, 16], 0), jaw * -0.5)
    cut(HOT, [-31, -7, -31, -19, -27, -29, -12, -29, -12, -7])
    cut(LAMP, [-28.4, -19, -25.4, -26.6, -19, -26.6, -19, -19], 0.6); disc(INK, -22.6, -21.8, 2); carve(INK, 0.7, [-17, -28, -17, -8]); carve(PAPER, 1, [-30, -12, -13, -12])
    disc(LAMP, -31, -10.4, 1.5, 0.6)
    const on = Math.floor(t * 2.5) % 2 === 0
    cut(on ? LAMP : HOT, [-22, -29.4, -21, -33, -17.6, -33, -16.6, -29.4], 0.5)
    if (on) for (let i = 0; i < 5; i++) { const a = -Math.PI * (0.14 + i * 0.18); carve(LAMP, 0.9, [-19.3 + Math.cos(a) * 5.5, -31 + Math.sin(a) * 5.5, -19.3 + Math.cos(a) * 8, -31 + Math.sin(a) * 8]) }
    for (const x of [-22, 14, 26]) { disc(INK, x, -5.6, 6); ring(PAPER, x, -5.6, 4.5, 0.8); inside(x, -5.6, 1, () => { for (let i = 0; i < 3; i++) carve(PAPER, 0.7, [-3 * Math.cos(i * 1.05), -3 * Math.sin(i * 1.05), 3 * Math.cos(i * 1.05), 3 * Math.sin(i * 1.05)]) }, roll) }
  }
  const bag = () => { cut(INK, [-4, 0, -4.8, -4, -2, -8, 2, -8, 4.8, -4, 4, 0], 0); trace([-4, 0, -4.8, -4, -2, -8, 2, -8, 4.8, -4, 4, 0]); g.lineWidth = 0.9; g.strokeStyle = PAPER; g.stroke(); carve(PAPER, 0.8, [-2, -8, -3, -10.6, 0, -8.6, 3, -10.6, 2, -8]); carve(PAPER, 0.7, [-2, -5.6, -2.6, -2]) }

  /** Bicycle and rider, facing right, wheels on the ground at 0. `th` is how far through a throw they are. */
  const rider = (spin: number, th: number, t: number, dark: number) => {
    const A: P = [-17, -10], B: P = [18, -10], C: P = [-3, -10.5]
    const [hx, hy, lean, chin] = pose(th, THROW)
    const holding = th > 0.16 && th < 0.7, crank = spin / 2.2, bob = Math.sin(crank * 2) * 0.45
    // light first: it falls on the road in front, as dots
    if (dark > 0.02) { g.fillStyle = LAMP; for (let i = 0; i < 15; i++) for (let j = -4; j <= 4; j++) { const d = i * 3.1 + (j & 1) * 1.55, y = -25 + d * 0.3 + j * (0.75 + d * 0.052), r = (1.5 - d * 0.029) * (1 - Math.abs(j) * 0.1) * dark; if (r > 0.15 && y < 0) { g.beginPath(); g.arc(30 + d, y, r, 0, 7); g.fill() } } }
    const lean2 = lean * Math.PI / 180, hip: P = [-9, -32.5 + bob * 0.4], neck: P = [hip[0] + Math.sin(lean2) * 20, hip[1] - Math.cos(lean2) * 20 + bob]
    const foot = (a: number): P => [C[0] + Math.cos(a) * 5, C[1] + Math.sin(a) * 5]
    const leg = (a: number, cloth: string) => {
      const f = foot(a), ankle: P = [f[0] - 2, f[1] - 3], knee = joint(hip, ankle, 14, 13.6, -1)
      limb(cloth, hip, knee, ankle, 4, 2.9, 2)
      cut(HOT, [ankle[0] - 2.4, ankle[1] - 1.4, ankle[0] + 2, ankle[1] - 1.6, ankle[0] + 6.4, f[1] - 1.6, ankle[0] + 6.6, f[1] + 0.4, ankle[0] - 2.4, f[1] + 0.4], 0.8)
      return knee
    }
    leg(crank + Math.PI, '#A9B0B4')
    carve(PAPER, 1.6, [C[0], C[1], foot(crank + Math.PI)[0], foot(crank + Math.PI)[1]])
    // wheels
    for (const [x, y] of [A, B]) {
      ring(INK, x, y, 9.6, 3.6); ring(PAPER, x, y, 9.6, 1.9)
      inside(x, y, 1, () => { for (let i = 0; i < 5; i++) { const a = i * Math.PI / 5; carve(PAPER, 0.42, [-9 * Math.cos(a), -9 * Math.sin(a), 9 * Math.cos(a), 9 * Math.sin(a)]) } disc(HOT, 5.6, 0, 1.1) }, spin)
      disc(PAPER, x, y, 1.9, 0.6)
    }
    // frame: a step-through, the kind that carries things
    const head: P = [12.4, -30], seat: P = [-10, -30]
    const tube = (w: number, ...pts: number[]) => { g.lineJoin = 'round'; carve(INK, w + 1.6, pts); carve(PAPER, w, pts) }
    tube(1.7, ...A, ...C, ...seat); tube(1.5, ...A, -8.6, -25); tube(2.2, ...C, 4, -14, 13, -26); tube(1.6, ...head, 15, -18, ...B)
    g.beginPath(); g.arc(A[0], A[1], 11.8, 3.3, 5.6); g.lineWidth = 1.5; g.strokeStyle = HOT; g.stroke()
    g.beginPath(); g.arc(B[0], B[1], 11.8, 3.8, 5.9); g.stroke()
    tube(1.4, ...head, 11, -36, 5.5, -35)
    cut(INK, [-15, -32.6, -5.4, -31.6, -5.4, -30.2, -9, -29.6, -15, -30.4], 0)
    ring(PAPER, C[0], C[1], 3, 0.9)
    // the crate, with the morning in it
    for (const [x, a] of [[16, -1.9], [19.6, -1.5], [23.4, -1.66], [26.6, -1.25]]) inside(x, -37.5, 1, () => roll(5.4, 1.75), a)
    cut(PAPER, [12.6, -36.5, 30, -36.5, 28.6, -25.5, 14, -25.5]); for (const y of [-33.4, -29.4]) carve(INK, 1, [13.4, y, 29.2, y]); carve(INK, 0.8, [18.4, -36.5, 18.8, -25.5]); carve(INK, 0.8, [24.4, -36.5, 24, -25.5])
    disc(LAMP, 29.4, -24.6, 1.9, 0.8)
    // far arm holds on
    limb('#B7331A', neck, joint(neck, [6, -35.6], 10.6, 10.6, 1), [6, -35.6], 2.6, 2.3, 1.7); disc(PAPER, 6, -35.8, 2, 0.7)
    leg(crank, PAPER); carve(INK, 1.6, [...C, ...foot(crank)])
    // scarf, behind
    const w = (i: number) => Math.sin(t * 5 + spin * 0.5 - i * 1.1) * (0.6 + i * 0.75), sx = neck[0] - 2, sy = neck[1] - 1.5
    cut(PAPER, [sx + 2, sy - 2, sx - 6, sy - 2.2 + w(1), sx - 13, sy - 0.8 + w(2), sx - 19, sy - 1.6 + w(3), sx - 18.4, sy + 2.6 + w(3), sx - 12.6, sy + 3 + w(2), sx - 6, sy + 1.8 + w(1), sx + 1, sy + 2])
    for (const i of [2.2, 2.7]) carve(HOT, 1.1, [sx - i * 6.4, sy - 1 + w(i), sx - i * 6.3, sy + 2.7 + w(i)])
    // coat
    const ux = Math.sin(lean2), uy = -Math.cos(lean2), on = (a: number, s: number): P => [hip[0] + ux * a - uy * s, hip[1] + uy * a + ux * s + (a / 20) * bob]
    cut(HOT, [...on(20.5, -3.4), ...on(13, -6), ...on(3, -6.6), hip[0] - 8.4, hip[1] + 4.6, hip[0] + 1, hip[1] + 4.4, ...on(1, 6), ...on(11, 5.6), ...on(19.6, 3.6)])
    for (const a of [4, 7.4, 10.8, 14.2]) carve(INK, 0.7, [...on(a, -5.9 + a * 0.06), ...on(a - 1.8, -2.2)])
    carve(INK, 0.7, [...on(17, 3.6), ...on(0, 4)])
    // head
    inside(neck[0], neck[1], 1, () => {
      cut(PAPER, [-3.4, -4, -3.6, -10, 4.6, -10.6, 5.2, -8, 7.4, -5.8, 5.2, -5, 5, -2.6, 2.6, -1, -1, -1])
      cut(INK, [-3.6, -4, -4, -9.4, 0, -9.6, -0.6, -6.6, -1.4, -3.4], 0)
      disc(INK, 3.6, -7.2, 0.75); carve(INK, 0.7, [2.8, -3.4, 4.4, -3.5]); disc(HOT, 2, -4.9, 0.9)
      g.beginPath(); g.moveTo(-5, -8.6); g.bezierCurveTo(-5.4, -17, 5.4, -17.4, 5.8, -9.4); g.closePath(); g.lineWidth = line * 2; g.strokeStyle = INK; g.stroke(); g.fillStyle = HOT; g.fill()
      cut(PAPER, [-5.4, -7.6, -5.4, -10, 6.4, -11, 6.6, -8.6], 0.7); disc(PAPER, -1, -16.6, 2.3, 0.8)
      cut(PAPER, [-3.6, -2.6, 4, -2.6, 4.6, 0.8, 0, 2.2, -4, 1], 0.8); carve(INK, 0.6, [-2, -0.6, 3, -0.8])
    }, lean2 * 0.35 + chin)
    // the arm that throws
    const s: P = on(18, 0), hand: P = [s[0] + hx, s[1] + hy], elbow = joint(s, hand, 11, 11, hx < 0 ? -1 : 1)
    if (holding) inside(...hand, 1, () => roll(8, 2.5), pose(th, [[0.16, 1.3], [0.3, 2.2], [0.42, 3.3], [0.56, 3.9], [0.655, 5.6], [0.7, 6.3]])[0])
    limb(HOT, s, elbow, hand, 3.2, 2.7, 2)
    disc(PAPER, ...hand, 2.5, 0.8)
    return { hand }
  }

  /** The paper in the air: a folded broadsheet going end over end, `w` by `h`. */
  const sheet = (w: number, h: number, turn: number, tumble: number, print: number) => {
    const c = Math.cos(tumble), hh = Math.max(h * 0.14, h * Math.abs(c)) / 2, e = Math.max(1, w * 0.008)
    g.save(); g.rotate(turn)
    cut(PAPER, [-w / 2, -hh, w / 2, -hh, w / 2, hh, -w / 2, hh], e)
    if (print > 0) {
      const y = (v: number) => -hh + v * hh * 2
      g.globalAlpha = print; g.fillStyle = INK
      if (c > 0) {
        g.fillRect(-w * 0.45, y(0.1), w * 0.9, hh * 0.09); g.fillRect(-w * 0.45, y(0.2), w * 0.62, hh * 0.34); g.fillRect(-w * 0.45, y(0.42), w * 0.44, hh * 0.34)
        for (let i = 0; i < 4; i++) g.fillRect(-w * 0.45, y(0.67 + i * 0.075), w * (i === 3 ? 0.3 : 0.52), hh * 0.05)
        g.fillStyle = HOT; g.beginPath(); g.ellipse(w * 0.29, y(0.62), w * 0.1, hh * 0.42, 0, 0, 7); g.fill()
      } else for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) g.fillRect(-w * 0.45 + j * w * 0.23, y(0.1 + i * 0.09), w * 0.2, hh * 0.05)
      g.globalAlpha = 1
    }
    g.restore()
  }

  /** Someone in slippers comes out for theirs. `a`: 0 inside, .5 bent down, 1 reading. */
  const neighbour = (a: number, has: boolean) => {
    const bend = arc(clamp(a / 0.8)) ** 0.7 * 1.25, hip: P = [0, -13]
    const n: P = [Math.sin(bend) * 12, hip[1] - Math.cos(bend) * 12]
    limb(PAPER, hip, [0.6, -7], [0, -1], 2.4, 2, 1.6); cut(PAPER, [-2, -1.4, 3.4, -1.4, 3.4, 0, -2, 0], 0.5)
    limb(HOT, n, [mix(n[0], 0, 0.5), mix(n[1], -13, 0.5)], [0, -9], 3, 3.8, 4.4)
    const s: P = [n[0], n[1] + 1.5], hand: P = has ? [s[0] + mix(5, 8, step(a, 0.7, 1)), s[1] + mix(9, 3, step(a, 0.6, 1))] : [s[0] + 2 + bend * 1.5, s[1] + 10]
    if (has) inside(hand[0] + 1.6, hand[1] - 1.4, 1, () => { if (a > 0.86) cut(PAPER, [-3, -5, 4, -4, 4, 5, -3, 4], 0.7); else roll(4.4, 1.5) }, a > 0.86 ? 0 : 0.2)
    limb(HOT, s, joint(s, hand, 6, 6, 1), hand, 1.9, 1.7, 1.3); disc(PAPER, ...hand, 1.4, 0.4)
    inside(n[0], n[1], 1, () => { disc(PAPER, 0.6, -5, 3.6, 0.6); cut(INK, [-3.4, -3, -3.8, -8.4, 0, -10.4, 4, -8.4, 3.6, -6.6, 0, -6.4, -0.8, -3], 0); disc(INK, 2.6, -5, 0.5) }, bend * 0.8)
  }

  return {
    draw(s: Shot, dpr: number) {
      const { p, seven, t, W, top, k, plan, rest, lid } = s, u = plan.u / dpr, floor = plan.floor / dpr
      const dark = 1 - clamp((s.light + 0.1) / 0.5)
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height)
      g.setTransform(dpr, 0, 0, dpr, 0, -top * dpr); g.lineJoin = 'round'; g.lineCap = 'butt'
      line = 1
      const near = <T,>(list: T[], x: (v: T) => number, want: number) => list.reduce((a, b) => (Math.abs(x(b) - want) < Math.abs(x(a) - want) ? b : a))
      const houses = plan.houses.filter(h => h.door > u * 6 * dpr && h.door < (W - u * 6) * dpr)

      // Smoke, once a house is up: dots that grow, drift and thin out.
      houses.forEach((h, i) => {
        const up = step(p, 0.08 + ((i * 7) % 5) * 0.07, 0.2 + ((i * 7) % 5) * 0.07)
        const q = plan.quiet[0], chimney = plan.floor - h.roof
        if (!up || i % 3 === 1 || (q && h.smoke > q[0] - 9 * plan.u && h.smoke < q[0] + q[2] + plan.u && chimney > q[1] && chimney - 10 * plan.u < q[1] + q[3])) return
        g.fillStyle = PAPER
        for (let j = 0; j < 11; j++) {
          const a = ((j / 11 + t * 0.045 + i * 0.3) % 1), r = u * 0.75 * up * Math.sin(Math.PI * Math.min(1, a * 1.15 + 0.12)) * (0.7 + a * 0.5)
          if (r > 0.3 && a < up) { g.beginPath(); g.arc(h.smoke / dpr + (a * a * 7 + Math.sin(a * 9 + j) * 0.7) * u, floor - h.roof / dpr - a * u * 9 - u * 0.4, r, 0, 7); g.lineWidth = 1.4; g.strokeStyle = INK; g.stroke(); g.fill() }
        }
      })

      // The one lit window: somebody at a desk, typing.
      if (plan.desk[2]) {
        const [x, y, w, h] = plan.desk.map(v => v / dpr), tap = Math.floor(t * 6)
        g.save(); trace([x, y, x + w, y, x + w, y + h, x, y + h]); g.clip()
        const q = h / 20
        inside(x + w * 0.42, y + h, q, () => {
          cut(INK, [-8, 0, -7, -8, -3, -10.4, 1.6, -10, 4, -6, 5, 0], 0); disc(INK, -0.4, -13.4, 3.5); cut(INK, [-3.6, -13, -3.4, -17, 1, -17.4, 3, -15], 0)
          carve(INK, 1.7, [1, -8, 6, -4.4 - (tap % 2) * 0.8, 10, -5 - (tap % 3 === 0 ? 1 : 0)])
          cut(INK, [9.4, -3.6, 13.6, -11.6, 14.6, -11.2, 10.8, -3], 0); g.fillStyle = INK; g.fillRect(-20, -3.6, 60, 5)
        })
        g.fillStyle = INK; g.fillRect(x + w / 2 - u * 0.08, y, u * 0.16, h * 0.42); g.fillRect(x, y + h * 0.42, w, u * 0.16)
        g.restore()
      }

      const path = (q: number) => throwX + (q < 0 ? throwX + k * 34 : W - throwX + k * 34) * (0.42 * q + 0.58 * q * q * q)
      const throwX = W * (W < 641 ? 0.36 : 0.5), LET = -0.356 // where the first paper leaves the hand
      const home = near(houses, h => h.door, (path(LET) + k * 66) * dpr), door = home.door / dpr
      const steps = floor - u * 0.4

      // The writer's cat, on the garden wall, who misses nothing.
      const own = near(houses, h => h.door, plan.desk[0] || W * dpr * 0.2), other = houses.filter(h => h !== home)
      const qx = (own === home ? near(other, h => h.door, home.door) : own).door / dpr, wh = u * 3.6
      cut(INK, [qx - u * 4.4, floor + 1, qx - u * 4.4, floor - wh, qx + u * 4.4, floor - wh, qx + u * 4.4, floor + 1], 0)
      carve(PAPER, Math.max(1, u * 0.16), [qx - u * 4.8, floor - wh, qx + u * 4.8, floor - wh])
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const y = floor - wh + (1.3 + r * 1.2) * u, x = qx + (c * 2.8 - 3.9 + r * 1.1) * u; carve(PAPER, Math.max(0.7, u * 0.09), [x, y, x + u * 1.7, y]) }

      const car = step(p / (seven - 0.14), 0.06, 0.6), van = step(p / (seven - 0.14), 0.46, 0.92)
      const kc = u * 0.4 // the far lane
      const q = clamp((p - seven) / 0.2, -1, 1), far = W * 0.5 + k * 40
      const rx = path(q)
      const watch = car > 0 && car < 1 ? mix(-far, far, car) : van > 0 && van < 1 ? W / 2 - qx : rx - qx
      // While the form is open over the wall, the cat has gone in. Half of one would show.
      const size = Math.min(Math.max(u * 0.31, 1.6), k * 1.4)
      if (qx + size * 9 < lid.x || qx - size * 9 > lid.x + lid.w || floor - wh - size * 22 > lid.y + lid.h) inside(qx, floor - wh, size, () => cat(t, clamp(watch / 90, -1, 1)))

      // A door opens a while after the paper lands on its step.
      const out = step(p, seven + 0.13, Math.min(1, seven + 0.36)), open = ramp(out, 0, 0.16), dw = u * 3, dh = u * 6.8
      cut(INK, [door - dw / 2 - u * 0.3, floor, door - dw / 2 - u * 0.3, floor - dh - u * 0.4, door + dw / 2 + u * 0.3, floor - dh - u * 0.4, door + dw / 2 + u * 0.3, floor], 0)
      carve(PAPER, Math.max(0.7, u * 0.1), [door - dw / 2, floor, door - dw / 2, floor - dh, door + dw / 2, floor - dh, door + dw / 2, floor])
      if (open) { g.fillStyle = LAMP; g.fillRect(door - dw / 2, floor - dh, dw * open, dh) }
      const hs = Math.max(k * 0.1, u * 0.255), early = step(q, -0.72, -0.2), left = step(q, LET, -0.14) // the first throw, to the house
      const mat: P = [door + dw * 0.5, steps]
      const took = out > 0.44
      if (q > -1 && left > 0 && !took) {
        const z = clamp(left), hand: P = [path(LET) + k * 15, floor - k * 58]
        inside(mix(hand[0], mat[0], z), mix(hand[1], mat[1] - k * 2, z * z) - arc(z) * k * 7, k * mix(1, 0.72, z), () => roll(8, 2.5), z * 9.6 + 0.1)
      }
      if (out > 0.1) inside(mix(door, door + dw * 0.45, ramp(out, 0.1, 0.24)), steps, hs, () => neighbour(step(out, 0.22, 0.86), took))

      if (car > 0 && car < 1) { const x = mix(-kc * 64, W + kc * 64, car); inside(x, floor, kc, () => streetcar(x / kc / 4.6)) }
      // Three bags have been out since last night. The truck stops for them, then goes.
      const stop = W * 0.52, load = step(van, 0.38, 0.7) * 3
      for (let i = 0; i < 3; i++) { const z = clamp(load - i); if (z < 1) inside(mix(stop + kc * (50 + i * 9), stop + kc * 38, z), floor - (arc(z) * 16 + z * 14) * kc, kc, bag, -z * 2) }
      if (van > 0 && van < 1) {
        const x = van < 0.36 ? mix(W + kc * 48, stop, 1 - (1 - van / 0.36) ** 2) : van > 0.72 ? mix(stop, -kc * 48, ((van - 0.72) / 0.28) ** 2) : stop
        inside(x, floor, kc, () => truck(x / kc / 5.6, t, load % 1))
      }

      // The carrier. Two throws on the way: one to a house, one to you.
      const late = step(q, -0.34, 0.16), th = late > 0 ? late : early, ground = floor + 3
      if (q > -1 && q < 1) inside(rx, ground, k, () => rider(rx / k / 10, th, t, dark))

      // Yours. Up off the hand, over, and down into the corner where the headline is.
      const go = seven + 0.002, fly = step(p, go, seven + FLIGHT)
      if (fly > 0) {
        const from: P = [throwX + k * 17, floor - k * 59], cx = rest.x + rest.w / 2, cy = rest.y + rest.h / 2, z = fly
        const e = z ** 1.35, big = z ** 2.7
        // It opens to a folded broadsheet in the air, faces the reader, then lies down flat.
        const w = mix(k * 17, rest.w, big), h = mix(mix(k * 6, w * 0.66, ramp(z, 0, 0.35)), rest.h, ramp(z, 0.62, 1))
        const drop = step(p, seven + FLIGHT, seven + FLIGHT + 0.035), hop = drop < 1 ? arc(drop) * Math.min(12, rest.h * 0.12) : 0
        const x = mix(from[0], cx, e) + arc(z) * k * 30, y = mix(from[1], cy, z ** 3.6) - arc(z) * k * 13 - hop
        g.save(); g.translate(x, y)
        sheet(w, h, -5.9 * (1 - z) ** 1.6 - 0.1 * (1 - z) + (drop < 1 ? Math.sin(drop * 9) * (1 - drop) * 0.022 : 0), (1 - clamp(z / 0.62)) ** 1.3 * 6.283, 1 - step(z, 0.86, 0.97))
        g.restore()
        // dust, as dots
        if (z >= 1 && drop < 1) for (let i = 0; i < 26; i++) {
          const side = i % 2 ? 1 : -1, r1 = ((i * 37) % 17) / 17, r2 = ((i * 53) % 13) / 13, d = 1 - (1 - drop) ** 2
          disc(PAPER, cx + side * (rest.w / 2 + d * (14 + r1 * 54)) , rest.y + rest.h * (0.12 + 0.7 * r2) - arc(d) * (6 + r2 * 22), (1.4 + r1 * 3) * (1 - drop), 0)
        }
        if (drop > 0.5) { g.fillStyle = INK; g.fillRect(rest.x + 12, rest.y + 7 - hop, (rest.w - 24) * ramp(drop, 0.5, 1), 3) }
      }
    },
  }
}
