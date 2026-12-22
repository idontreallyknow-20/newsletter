// The page that isn't there: the front page's street a little closer, one
// window on, and the cat at the door of 404 beside the place where the paper
// goes. npm run art writes it to public/sky/doorstep.svg.
import { writeFileSync } from 'node:fs'
import { L, N, O, P } from './cut.mjs'

const W = 1440, H = 1000, FLOOR = 926, D = '#5d6a95'
let s = 41
const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const n = v => String(Math.round(v * 10) / 10), out = []
const poly = (p, c = N) => out.push(`<path fill="${c}" d="M${p.map(q => q.map(n).join(' ')).join('L')}z"/>`)
const rect = (x, y, w, h, c = N) => out.push(`<path fill="${c}" d="M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z"/>`)
const line = (d, w, c = N, more = '') => out.push(`<path fill="none" stroke="${c}" stroke-width="${w}"${more} d="${d}"/>`)

// The sky. Each row of dots is one dashed line, and a cloud is the same row again with larger dots.
const STEP = 10, clouds = [[840, 96, 230, 44], [640, 150, 260, 20], [610, 318, 250, 24], [350, 350, 240, 18], [1330, 226, 210, 38], [1130, 268, 200, 16], [110, 560, 260, 28], [860, 508, 180, 16]]
const light = (x, y) => clouds.reduce((a, [cx, cy, rx, ry]) => a + Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy + (x - cx) * 0.07) / ry) ** 2), 0) * (1 + 0.16 * Math.sin(x / 37 + y / 23) + 0.12 * Math.sin(x / 17 - y / 11))
let rows = ''
for (let i = 0, y = 3; y < FLOOR; i++, y += STEP / 2) {
  const odd = (i % 2) * STEP / 2, row = (a, b, w) => { rows += `<path stroke-width="${w}" d="M${a} ${y}H${b}"/>` }
  row(odd, W, n(2 + 0.3 * Math.sin(y / 60) + Math.max(0, y - 560) / 420))
  for (const [least, w] of [[0.2, 2.7], [0.36, 3.2], [0.54, 3.8], [0.74, 4.4]]) for (let x = odd, from = -1; x <= W + STEP; x += STEP) {
    const on = x <= W && light(x, y) > least
    if (on && from < 0) from = x
    if (!on && from >= 0) { row(from, x - STEP + 0.1, w); from = -1 }
  }
}
out.push(`<g stroke="${P}" stroke-linecap="round" stroke-dasharray="0 ${STEP}">${rows}</g>`)
let stars = ''
for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * 640, a = 2 + r() * 2.2; stars += `M${n(x)} ${n(y - a)}l${n(a)} ${n(a)}l${n(-a)} ${n(a)}l${n(-a)} ${n(-a)}z` }
out.push(`<path fill="${N}" stroke="${P}" stroke-width="1.3" d="${stars}"/>`)

// The houses across the way, asleep.
const house = (x, w, h, flip) => {
  const top = FLOOR - h, bay = w * 0.56, bx = flip ? x : x + w - bay, cx = flip ? x + w * 0.8 : x + w * 0.1
  poly([[x, FLOOR + 1], [x, top], [x - 7, top], [x + w * (flip ? 0.7 : 0.3), top - 46], [x + w + 7, top], [x + w, top], [x + w, FLOOR + 1]])
  poly([[bx - 7, top + 8], [bx + bay / 2, top - 76], [bx + bay + 7, top + 8]]); rect(cx, top - 58, 15, 60); rect(cx - 3, top - 60, 21, 6)
}
const tree = (x, k) => { const go = (x0, y0, a, l, w) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; line(`M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`, n(w)); if (l > 20) for (const t of [-0.5, 0.42]) go(x1, y1, a + t * (0.8 + r() * 0.4), l * (0.68 + r() * 0.12), w * 0.62) }; go(x, FLOOR, -Math.PI / 2, 74 * k, 9 * k) }
for (const [x, w, h, f] of [[-40, 146, 206, 0], [196, 168, 190, 1], [378, 158, 214, 0], [640, 172, 200, 1], [828, 132, 178, 0], [1376, 120, 204, 1]]) house(x, w, h, f)
tree(150, 1); tree(588, 1.1)
const poles = [118, 596, 984]
for (const x of poles) { rect(x - 4, 560, 8, 370); rect(x - 32, 580, 64, 5); rect(x - 24, 602, 48, 5) }
line(poles.slice(1).map((x, i) => [[-30, 578], [30, 578], [-22, 600]].map(([a, y]) => `M${poles[i] + a} ${y}Q${(poles[i] + x) / 2} ${y + 62} ${x + a} ${y}`).join('')).join('') + `M-60 600Q30 636 88 578M954 578Q1230 660 1500 590M-60 622Q30 650 96 600M962 600Q1230 690 1500 610`, 2)

// Number 404. Bay and gable to the left, the porch to the right.
const X = 1010, top = 640
poly([[X, FLOOR + 1], [X, top], [X - 14, top], [X + 230, 536], [X + 356, top], [X + 342, top], [X + 342, FLOOR + 1]])
poly([[X - 16, top + 16], [X + 92, 470], [X + 200, top + 16]]); rect(X + 268, 512, 32, 110); rect(X + 262, 508, 44, 12)
line(`M${X - 16} ${top + 16}L${X + 92} 470L${X + 200} ${top + 16}M${X + 206} ${top}H${X + 356}`, 2.4, P)
for (let i = 0; i < 4; i++) line(`M${X + 78 - i * 14} ${520 + i * 24}h${28 + i * 28}`, 1.6, D)
const sash = (x, y, w, h, c) => { out.push(`<path fill="${c}" stroke="${c === N ? D : N}" stroke-width="2" d="M${x} ${y}h${w}v${h}h${-w}z"/>`); line(`M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}`, c === N ? 2 : 4, c === N ? D : N) }
sash(X + 34, 664, 50, 70, N); sash(X + 100, 664, 50, 70, N); sash(X + 241, 652, 46, 48, N)
// The window that is on, and what it lights.
rect(X + 24, 776, 136, 92, L); line(`M${X + 92} 776v92M${X + 24} 806h136`, 5); line(`M${X + 16} 871h152`, 5, P)
poly([[X + 38, 868], [X + 42, 850], [X + 64, 850], [X + 68, 868]]); line(`M${X + 53} 852q-2-18-15-22M${X + 53} 852q0-22 5-32M${X + 53} 852q4-14 17-15`, 4)
for (let y = 886; y < FLOOR; y += 9) line(`M${X + 14 + ((y - 886) / 9 % 2) * 40} ${y}h38m46 0h30`, 1.6, D)
// Somebody is up, so there is a fire. Each puff drifts to the place and size of the next one, so the smoke never starts over.
const puffs = [[-2, 9, 0.1], [0, 0, 7], [9, -11, 9], [4, -26, 8], [17, -36, 11], [30, -50, 8], [27, -64, 5], [42, -70, 6], [58, -84, 0]]
puffs.slice(0, -1).forEach(([x, y, k], i) => { const [a, b, c] = puffs[i + 1]; out.push(`<g transform="translate(${X + 284 + x} ${498 + y})"><circle class="puff" style="--x:${a - x}px;--y:${b - y}px;--k:${(c / k).toFixed(2)}" r="${k}" fill="${P}" stroke="${N}" stroke-width="${Math.min(3, k)}"/></g>`) })
// The porch: a small roof on two posts, the door, three steps.
poly([[X + 176, 754], [X + 200, 716], [X + 328, 716], [X + 352, 754]]); line(`M${X + 172} 756h184M${X + 200} 716h128`, 3, P)
rect(X + 186, 757, 7, 120, P); rect(X + 336, 757, 7, 120, P)
line(`M${X + 233} 876V772h62v104`, 3, P); line(`M${X + 243} 784h42v32h-42zM${X + 243} 828h42v38h-42z`, 2, D); out.push(`<circle cx="${X + 287}" cy="808" r="3" fill="${L}"/>`)
// 404, cut out of tin
const four = x => `M${x + 9} 723l-10 16v5h10v7h6v-7h4v-5h-4v-16zM${x + 9} 739h-5l5-8z`
out.push(`<path fill="${L}" fill-rule="evenodd" d="${four(X + 230)}M${X + 255} 723h17v28h-17zM${X + 261} 728v18h5v-18z${four(X + 279)}"/>`)
rect(X + 176, 876, 176, 5, P); for (let i = 1; i < 3; i++) { rect(X + 176 - i * 16, 876 + i * 18, 176 + i * 32, 4, P); line(`M${X + 200 - i * 20} ${886 + i * 18}h60m24 0h84`, 1.4, D) }

// The light of the window on the ground.
let spill = ''
for (let i = 0, y = 888; y < 976; i++, y += 4.5) spill += `<path stroke-width="${n(4.8 - i * 0.18)}" d="M${n(X + 22 - Math.round(i / 2) * 9 + (i % 2) * 4.5)} ${n(y)}H${n(X + 162 - i * 1.5)}"/>`
out.push(`<g stroke="${L}" stroke-linecap="round" stroke-dasharray="0 9">${spill}</g>`)

// Where the paper goes, and who has been sitting beside the place.
out.push(`<g transform="translate(${X + 304} 893) rotate(7)"><path fill="${N}" stroke="${P}" stroke-width="2.6" stroke-dasharray="7 5" d="M-23-1v-66h46v66z"/><circle cy="-51" r="8" fill="none" stroke="${O}" stroke-width="2.4" stroke-dasharray="4 3"/><path fill="none" stroke="${D}" stroke-width="2.4" stroke-dasharray="6 4" d="M-14-34h28M-14-26h28M-14-18h28M-14-10h16"/></g>`)
const tail = 'M-4-1C-9 2-8 8-4 11', body = 'M-6 0C-8-8-3-13 1-13.5C5-12 5.6-5 5.6 0z', head = 'M-1-15.5l-.2-6.1l3 2.4h3l3-2.4l-.2 6.1l-2 3.1h-4.6z'
out.push(`<g transform="translate(${X + 236} 893) scale(3.3)" fill="none" stroke-linecap="round"><g class="tail"><path stroke="${N}" stroke-width="4" d="${tail}"/><path stroke="${P}" stroke-width="2.4" d="${tail}"/></g><path fill="${P}" stroke="${N}" stroke-width="1.6" paint-order="stroke" d="${body}"/><path stroke="${N}" stroke-width=".9" d="M-5.6-9l3.8.7M-6.2-6.4l3.8.7M-6.6-3.8l3.8.7M2.6 0L2.2-5M0-.2v-1.4"/><path fill="${P}" stroke="${N}" stroke-width="1.6" paint-order="stroke" stroke-linejoin="round" d="${head}"/><path stroke="${N}" stroke-width=".9" d="M2-19l.2 1.6M4.1-19l-.1 1.6"/><g fill="${N}"><circle cx="2.1" cy="-15.8" r=".85"/><circle cx="6" cy="-15.8" r=".85"/></g><circle cx="4.1" cy="-14.2" r=".6" fill="${O}"/></g>`)

// Browsers do not tell a picture about reduced motion, so the page asks for the moving one by name: doorstep.svg#live.
const style = '<style>.tail{transform-origin:-4px -1px}#live:target .tail{animation:wag 1.85s ease-in-out infinite alternate}#live:target .puff{animation:puff 2.4s linear infinite}@keyframes puff{to{transform:translate(var(--x),var(--y)) scale(var(--k))}}@keyframes wag{from{transform:rotate(16deg)}to{transform:rotate(-20deg)}}</style>'
const svg = `<svg xmlns="http://www.w3.org/2000/svg" id="live" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${style}<rect width="${W}" height="${H}" fill="${N}"/>${out.join('')}</svg>`
writeFileSync(new URL('../../public/sky/doorstep.svg', import.meta.url), svg)
console.log(`doorstep, ${Math.round(svg.length / 1024)} KB`)
