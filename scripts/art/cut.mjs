// The knife. Every picture on the site is cut with these few strokes: edges
// that wander a little, slivers gouged out of the block, and rows of dots that
// grow toward the light. The same numbers always give the same print.

export const N = '#101a38', P = '#e6e8e4', O = '#f0431e', L = '#ffcf70'
/** Ink that stays dark at night too, for what is drawn on a yellow or orange ground. */
export const K = '#0f1a37'
const WHITE = '#f4f5f2', NIGHT = `<style>@media(prefers-color-scheme:dark){[fill="${N}"]{fill:${P}}[stroke="${N}"]{stroke:${P}}[fill="${WHITE}"]{fill:${N}}[stroke="${WHITE}"]{stroke:${N}}}</style>`
export const W = 240, H = 160

const f = n => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, '$1.')
const pair = (x, y) => `${f(x)}${f(y)[0] === '-' ? '' : ' '}${f(y)}`

export function block(seed) {
  let s = seed * 7919
  const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const j = a => (r() - 0.5) * 2 * a
  const out = []; let defs = '', id = 0, m = [1, 0, 0, 1, 0, 0]
  const on = ([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
  const size = () => Math.hypot(m[0], m[1])
  const pts = p => (Array.isArray(p) ? p : p.trim().split(/\s+/).map(q => { const o = q.replace('!', '').split(',').map(Number); if (q.endsWith('!')) o.sharp = true; return o }))
  const put = (d, c, extra = '') => { const last = out.at(-1); if (last && !last.raw && last.c === c && last.extra === extra && !extra.includes('evenodd')) last.d += d; else out.push({ d, c, extra }) }

  /** Straight cuts between points, none of them quite straight. */
  const roughD = (list, amp) => {
    const q = pts(list).map(on), o = []
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 13)), nx = (a[1] - b[1]) / (len || 1), ny = (b[0] - a[0]) / (len || 1)
      o.push([a[0] + j(amp * 0.6), a[1] + j(amp * 0.6)])
      for (let k = 1; k < n; k++) { const t = (k + j(0.25)) / n, w = j(amp); o.push([a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + ny * w]) }
    })
    let [x, y] = o[0], d = `M${pair(x, y)}`; x = +x.toFixed(1); y = +y.toFixed(1)
    d += 'l' + o.slice(1).map(p => { const dx = +(p[0] - x).toFixed(1), dy = +(p[1] - y).toFixed(1); x = +(x + dx).toFixed(1); y = +(y + dy).toFixed(1); return pair(dx, dy) }).join(' ').replace(/ -/g, '-') + 'z'
    return d
  }
  /** A soft shape through its points. A point written "x,y!" is a corner. */
  const softD = (list, open) => {
    const src = pts(list), q = src.map(on), n = q.length, get = i => (open ? q[Math.max(0, Math.min(n - 1, i))] : q[(i + n) % n])
    let d = `M${pair(...q[0])}`
    for (let i = 0; i < (open ? n - 1 : n); i++) {
      const a = get(i - 1), b = get(i), c = get(i + 1), e = get(i + 2), sb = src[(i + n) % n].sharp, sc = src[(i + 1) % n].sharp, k = 5.6
      const p1 = sb ? [b[0] + (c[0] - b[0]) / 4, b[1] + (c[1] - b[1]) / 4] : [b[0] + (c[0] - a[0]) / k, b[1] + (c[1] - a[1]) / k]
      const p2 = sc ? [c[0] - (c[0] - b[0]) / 4, c[1] - (c[1] - b[1]) / 4] : [c[0] - (e[0] - b[0]) / k, c[1] - (e[1] - b[1]) / k]
      d += `C${pair(...p1)} ${pair(...p2)} ${pair(...c)}`
    }
    return d + (open ? '' : 'z')
  }
  const ring = (cx, cy, rx, ry = rx, n = 0) => { const c = n || Math.max(8, Math.round((rx + ry) * size() / 3)); return Array.from({ length: c }, (_, i) => { const a = i / c * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] }) }

  const b = {
    r, j,
    poly: (p, c = N, amp = 0.45) => put(roughD(p, amp), c),
    rect: (x, y, w, h, c = N, amp = 0.4) => put(roughD([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], amp), c),
    soft: (p, c = N) => put(softD(p), c),
    oval: (cx, cy, rx, ry = rx, c = N) => put(softD(ring(cx, cy, rx, ry).map(([x, y]) => [x + j(0.18), y + j(0.18)])), c),
    /** One shape with holes in it. */
    holed: (outer, holes, c = N) => put([outer, ...holes].map(p => (typeof p === 'string' && p.startsWith('~') ? softD(p.slice(1)) : roughD(p, 0.4))).join(''), c, ' fill-rule="evenodd"'),
    line: (p, w, c = N, soft = true) => put(soft ? softD(p, true) : 'M' + pts(p).map(on).map(q => pair(...q)).join('L'), c, ` fill="none" stroke="${c}" stroke-width="${f(w * size())}" stroke-linejoin="round" stroke-linecap="round"`),
    /** One push of the gouge: thin, wide, thin. */
    gouge: (x1, y1, x2, y2, w = 1.2, c = P, bend = 0) => {
      const [a, z] = [on([x1, y1]), on([x2, y2])], len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, nx = (a[1] - z[1]) / len, ny = (z[0] - a[0]) / len, k = w * size(), t = 0.35 + r() * 0.3
      const mx = a[0] + (z[0] - a[0]) * t + nx * bend, my = a[1] + (z[1] - a[1]) * t + ny * bend
      put(`M${pair(...a)}Q${pair(mx + nx * k, my + ny * k)} ${pair(...z)}Q${pair(mx - nx * k, my - ny * k)} ${pair(...a)}z`, c)
    },
    /** A row of gouges that starts along one edge and dies out across the shape. */
    comb: (x1, y1, x2, y2, n, dx, dy, w = 1, c = P) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, k = 0.5 + r() * 0.5; b.gouge(x1 + (x2 - x1) * t + j(0.3), y1 + (y2 - y1) * t + j(0.3), x1 + (x2 - x1) * t + dx * k, y1 + (y2 - y1) * t + dy * k, w * (0.7 + r() * 0.5), c) } },
    /** Rows of dots inside a shape, from one size to another. Each row is one dashed line. */
    dots: (p, step, from, to, c = P) => {
      const isSoft = typeof p === 'string' && p.startsWith('~'), q = pts(isSoft ? p.slice(1) : p).map(on), xs = q.map(v => v[0]), ys = q.map(v => v[1])
      const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, y0 = Math.min(...ys) - 3, y1 = Math.max(...ys) + 3, k = ++id
      defs += `<clipPath id="c${k}"><path d="${isSoft ? softD(p.slice(1)) : 'M' + q.map(v => pair(...v)).join('L') + 'z'}"/></clipPath>`
      const rows = Math.ceil((y1 - y0) / (step / 2)); let g = ''
      for (let i = 0; i < rows; i++) { const y = y0 + i * step / 2, w = from + (to - from) * i / (rows - 1 || 1); if (w > 0.25) g += `<path d="M${f(x0 + (i % 2) * step / 2)} ${f(y)}H${f(x1)}" stroke-width="${f(w)}"/>` }
      out.push({ raw: `<g clip-path="url(#c${k})" stroke="${c}" stroke-linecap="round" stroke-dasharray="0 ${f(step)}">${g}</g>` })
    },
    /** Draw something somewhere else, larger, smaller or facing the other way. */
    at: (x, y, k, draw, { flip = false, turn = 0 } = {}) => {
      const old = m, a = turn * Math.PI / 180, sx = flip ? -k : k, n = [Math.cos(a) * sx, Math.sin(a) * sx, -Math.sin(a) * k, Math.cos(a) * k, x, y]
      m = [old[0] * n[0] + old[2] * n[1], old[1] * n[0] + old[3] * n[1], old[0] * n[2] + old[2] * n[3], old[1] * n[2] + old[3] * n[3], ...on([x, y])]
      draw(b); m = old
    },
    /** The light ink gets a dark edge from the key block, printed a hair low, so a white coat still shows on a white morning. `night` is for the pages people read: white a shade over the paper, and on a dark page the dark parts print light. */
    svg: ({ w = W, h = H, night } = {}) => {
      let key = '', body = '', n = 0
      for (const o of out) {
        const light = o.c === P || o.c === L, stroke = o.extra?.includes('stroke=')
        if (o.raw) body += o.raw
        else if (stroke) { body += `<path d="${o.d}"${o.extra}/>`; if (light) key += `<path d="${o.d}"${o.extra.replace(/stroke="[^"]+"/, '').replace(/stroke-width="([^"]+)"/, (_, w) => `stroke-width="${f(+w + 1.7)}"`)}/>` }
        else if (light) { defs += `<path id="l${n}" d="${o.d}"${o.extra}/>`; body += `<use href="#l${n}" fill="${o.c}"/>`; key += `<use href="#l${n++}" fill="${N}"/>` }
        else body += `<path fill="${o.c}"${o.extra} d="${o.d}"/>`
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${night ? NIGHT : ''}${defs ? `<defs>${defs}</defs>` : ''}${key ? `<g stroke="${N}" stroke-width="${night ? 2.3 : 1.7}" stroke-linejoin="round" transform="translate(${night ? '.35 .3' : '.55 .45'})">${key}</g>` : ''}${body}</svg>`
      return night ? svg.replaceAll(P, WHITE).replaceAll(`{fill:${WHITE}}`, `{fill:${P}}`).replaceAll(`{stroke:${WHITE}}`, `{stroke:${P}}`) : svg
    },
  }
  return b
}
