// The street under the sky: a drawing made of numbers, the same every time.
// Red is what stands in front, green is a window (how early it lights up),
// blue is what stands far behind.

function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export interface House { x: number; w: number; h: number; door: number; smoke: number; roof: number }
/** Where things stand, for whoever lives and passes there. */
export interface Plan { u: number; floor: number; houses: House[]; desk: Box; quiet: Box[] }
/** Left, top, width, height. */
export type Box = [number, number, number, number]

/** `room` is how much height the houses may use, so they never stand in front of the words above them.
 * Where they must, no window lights up behind the words (the first of `quiet`), and whoever is up at 2:41 lives clear of all of them. */
export function drawStreet(w: number, h: number, room: number, ground: number, plan?: Plan, quiet: Box[] = []): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')!
  const r = random(41)
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h)
  g.globalCompositeOperation = 'lighter' // channels add up instead of covering each other
  const u = Math.max(h * 0.0048, Math.min(h * 0.0125, room / 29)) // one brick, more or less
  const floor = Math.round(h - ground)
  const near = '#f00', far = '#00f'

  // Far away: a line of roofs, some towers, treetops.
  g.fillStyle = far
  for (let x = -10; x < w + 40;) {
    const bw = u * (4 + r() * 7), tall = r() < 0.12, bh = u * (tall ? 20 + r() * 9 : 9 + r() * 5)
    g.beginPath()
    if (tall) g.rect(x, floor - bh, bw * 0.8, bh)
    else { g.moveTo(x, floor); g.lineTo(x, floor - bh * 0.72); g.lineTo(x + bw / 2, floor - bh); g.lineTo(x + bw, floor - bh * 0.72); g.lineTo(x + bw, floor) }
    g.fill()
    x += bw * (tall ? 1.5 : 0.96)
  }

  g.fillStyle = near
  g.fillRect(0, floor - 1, w, h - floor + 1)

  // The houses. Tall and narrow with a gable at the front, the way this city built them.
  const houses: House[] = []
  let n = 0
  const count = Math.ceil(w / (u * 17)) + 1
  const early = Math.max(1, Math.floor(count * 0.24)) // the house that is awake at 2:41, or the next one with a clear window
  const under = (b: Box, q: Box | undefined, m = u) => !!q && b[0] < q[0] + q[2] + m && b[0] + b[2] > q[0] - m && b[1] < q[1] + q[3] + m && b[1] + b[3] > q[1] - m
  let up = -1
  for (let x = -u * 5; x < w + u * 4; n++) {
    const hw = u * (13 + r() * 5), hh = u * (15 + r() * 5), top = floor - hh, peak = top - u * (6 + r() * 3)
    const flip = r() < 0.5, bay = hw * 0.56
    g.fillStyle = near
    g.fillRect(x, top, hw, hh)
    // side roof, then the front gable over the bay
    const over = u * 0.7
    g.beginPath()
    g.moveTo(x - over, top + 1); g.lineTo(x + hw * (flip ? 0.7 : 0.3), top - u * 4.6); g.lineTo(x + hw + over, top + 1); g.fill()
    const bx = flip ? x : x + hw - bay
    g.beginPath(); g.moveTo(bx - over, top + u * 0.8); g.lineTo(bx + bay / 2, peak); g.lineTo(bx + bay + over, top + u * 0.8); g.fill()
    // chimney
    const cx = flip ? x + hw * 0.82 : x + hw * 0.12
    g.fillRect(cx, top - u * 5.6, u * 1.5, u * 6)
    g.fillRect(cx - u * 0.25, top - u * 5.8, u * 2, u * 0.6)

    // Red stays under each pane, so the sashes are part of the house.
    const desk: Box = [bx + bay * 0.13, top + u * 1.9, bay * 0.74, u * 5]
    if (up < 0 && n >= early && desk[0] > 0 && desk[0] + desk[2] < w && !quiet.some(q => under(desk, q))) up = n
    const writing = n === up, wake = writing || (up < 0 && n === early) ? 0 : 0.12 + r() * 0.88
    const spots: Box[] = []
    for (let k = 0; k < 2; k++) {
      const wy = top + u * (2.2 + k * 6.6)
      // The one who is up writes at a wide window.
      if (writing && k === 0) spots.push(desk)
      else spots.push([bx + bay * 0.16, wy, bay * 0.3, u * 3.6], [bx + bay * 0.54, wy, bay * 0.3, u * 3.6])
      const sx = flip ? bx + bay + (hw - bay) * 0.28 : x + (hw - bay) * 0.24
      if (k === 0) spots.push([sx, wy, (hw - bay) * 0.46, u * 3.2])
    }
    spots.push([bx + bay / 2 - u * 0.8, peak + u * 3.3, u * 1.6, u * 1.9])
    spots.map(q => q.map(Math.round) as Box).forEach(([a, b, ww, wh], i) => {
      const isDesk = writing && i === 0
      if (isDesk && plan) plan.desk = [a, b, ww, wh]
      const order = isDesk ? 0 : Math.min(0.94, wake * 0.86 + 0.14 + (i % 3) * 0.05 + r() * 0.16)
      if (under([a, b, ww, wh], quiet[0], u * 0.6)) return
      g.globalCompositeOperation = 'source-over'
      const bar = Math.max(1, Math.round(u * 0.16)), cw = Math.round((ww - bar) / 2), ch = Math.round((wh - bar) / 2)
      g.fillStyle = `rgb(255,${Math.round(30 + order * 215)},0)`
      if (isDesk) g.fillRect(a, b, ww, wh)
      else for (const [ii, jj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(a + ii * (cw + bar), b + jj * (ch + bar), cw, ch)
      g.globalCompositeOperation = 'lighter'
    })
    houses.push({ x, w: hw, h: hh, door: flip ? bx + bay + (hw - bay) * 0.5 : x + (hw - bay) * 0.5, smoke: cx + u * 0.75, roof: floor - top + u * 5.8 })
    x += hw + u * (r() < 0.32 ? 7 + r() * 6 : 1.6)
  }

  if (plan) Object.assign(plan, { u, floor, houses, quiet })
  if (plan && up < 0) plan.desk = [0, 0, 0, 0]

  g.globalCompositeOperation = 'lighter'
  g.strokeStyle = near; g.fillStyle = near; g.lineCap = 'round'

  // Bare trees in the gaps.
  const branch = (x: number, y: number, len: number, angle: number, width: number) => {
    if (len < u * 0.5 || width < 0.4) return
    const x2 = x + Math.cos(angle) * len, y2 = y + Math.sin(angle) * len
    g.lineWidth = width; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke()
    const kids = width > u * 0.5 ? 3 : 2
    for (let i = 0; i < kids; i++) branch(x2, y2, len * (0.66 + r() * 0.16), angle + (i - (kids - 1) / 2) * (0.5 + r() * 0.3) + (r() - 0.5) * 0.24, width * 0.62)
  }
  houses.forEach((q, i) => {
    const next = houses[i + 1]
    if (next && next.x - (q.x + q.w) > u * 5) branch((q.x + q.w + next.x) / 2, floor, u * (5.5 + r() * 2), -Math.PI / 2 + (r() - 0.5) * 0.1, u * 0.95)
  })

  // Hydro poles, and the wires between them.
  const gap = Math.max(u * 44, w / Math.max(2, Math.round(w / (u * 52)))), poles: [number, number][] = []
  for (let x = gap * 0.62 - gap; x < w + gap; x += gap) {
    const top = floor - u * (26.4 + r()), pw = Math.max(1.5, u * 0.55)
    poles.push([x, top])
    g.fillRect(x - pw / 2, top - u * 1.5, pw, floor - top + u * 1.5)
    for (const [dy, half] of [[0, 4.4], [3.2, 3.2]]) {
      g.fillRect(x - u * half, top + u * dy, u * half * 2, Math.max(1, u * 0.36))
      for (const k of [-1, -0.45, 0.45, 1]) g.fillRect(x + u * half * k * 0.92 - 1, top + u * dy - u * 0.7, Math.max(1.5, u * 0.3), u * 0.8)
    }
    g.fillRect(x + pw, top + u * 4.6, u * 1.7, u * 2.8) // transformer
  }
  g.lineWidth = Math.max(1, u * 0.1)
  for (let i = 0; i < poles.length - 1; i++) for (const [dx, dy, sag] of [[-4, -0.7, 5], [-1.9, -0.7, 5.6], [4, -0.7, 5.2], [2.8, 2.6, 6.4]]) {
    const [x1, y1] = poles[i], [x2, y2] = poles[i + 1]
    g.beginPath(); g.moveTo(x1 + u * dx, y1 + u * dy)
    g.quadraticCurveTo((x1 + x2) / 2 + u * dx, (y1 + y2) / 2 + u * (dy + sag * 1.6), x2 + u * dx, y2 + u * dy); g.stroke()
  }
  return c
}
