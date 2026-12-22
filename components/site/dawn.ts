// What time it is at each point of the scroll. In winter the paper comes before
// the sun; in summer the sun is up first. Either way 7:00 is when it is thrown.

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const ramp = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** How much scroll the paper spends in the air. */
export const FLIGHT = 0.1

export function dawn(first: number, sunrise: number) {
  const dark = sunrise > 420
  const seven = dark ? 0.5 : 0.72
  const stops: [number, number][] = dark
    ? [[0, first], [0.3, 402], [seven, 420], [0.62, Math.min(424, sunrise)], [0.76, sunrise], [1, sunrise + 8]]
    : [[0, first], [0.2, Math.min(sunrise - 16, 380)], [0.4, sunrise], [0.56, Math.max(sunrise, 410)], [seven, 420], [1, 426]]
  const from = dark ? 0.44 : 0.12, to = dark ? 0.985 : 0.66, at = (p: number) => clamp((p - from) / (to - from))
  return {
    seven,
    /** Where the sun comes up. */
    rise: dark ? 0.76 : 0.4,
    minutes(p: number) {
      const i = Math.max(1, stops.findIndex(s => p <= s[0])), [a, m] = stops[i - 1], [b, n] = stops[i]
      return mix(m, n, clamp((p - a) / (b - a)))
    },
    /** How far morning has come up the sky. */
    light: (p: number) => mix(-0.42, 1.62, ramp(at(p), 0, 1) * 0.55 + at(p) * 0.45),
    glow: (p: number) => ramp(at(p), 0, 0.28) * (1 - ramp(at(p), 0.66, 0.95)),
    up: (p: number) => ramp(at(p), 0.18, 0.62),
    dock: (p: number) => ramp(at(p), 0.64, 0.95),
    lit: (p: number) => mix(0.04, 1, clamp(p / (seven + 0.06))),
  }
}
