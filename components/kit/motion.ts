// Shared by the kit: one spring, one answer to "should this move", one slow-motion switch.

/** True when the reader asked for less motion, or a demo has it switched on for this part of the page. */
export function still(el?: Element | null): boolean {
  if (typeof window === 'undefined') return true
  return Boolean(el?.closest('[data-motion="reduced"]')) || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** How many times slower than normal to run. The demo page sets --slow. */
export function slow(el?: Element | null): number {
  return el ? Number(getComputedStyle(el).getPropertyValue('--slow')) || 1 : 1
}

/** Numbers that chase a target. Interrupting it keeps the speed it had, so nothing snaps. */
export function spring(size: number, onFrame: (v: number[]) => void, { stiffness = 260, damping = 22 } = {}) {
  const at = Array<number>(size).fill(0), speed = Array<number>(size).fill(0)
  let to = Array<number>(size).fill(0), frame = 0, last = 0, pace = 1
  const tick = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016) / pace
    last = now
    let moving = false
    for (let i = 0; i < size; i++) {
      // Two half steps keep a stiff spring stable at 30 frames a second.
      for (let k = 0; k < 2; k++) {
        speed[i] += ((to[i] - at[i]) * stiffness - speed[i] * damping) * dt / 2
        at[i] += speed[i] * dt / 2
      }
      if (Math.abs(to[i] - at[i]) > 0.01 || Math.abs(speed[i]) > 0.05) moving = true
      else { at[i] = to[i]; speed[i] = 0 }
    }
    onFrame(at)
    frame = moving ? requestAnimationFrame(tick) : 0
  }
  return {
    to(next: number[], slowdown = 1) { to = next; pace = slowdown; if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick) } },
    kick(add: number[]) { add.forEach((a, i) => { speed[i] += a }) },
    stop() { cancelAnimationFrame(frame); frame = 0 },
  }
}
