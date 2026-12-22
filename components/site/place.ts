/** What is printed at a point. While one page turns into another the browser answers with the whole page, so then it is looked up by where things are. */
export function under(x: number, y: number): Element | null {
  const seen = document.elementFromPoint(x, y), holds = (c: Element) => { const b = c.getBoundingClientRect(); return b.left <= x && x < b.right && b.top <= y && y < b.bottom }
  if (seen !== document.documentElement && seen !== document.body) return seen
  let on: Element | null = null
  for (let next = [...document.body.children].find(holds); next; next = [...next.children].find(holds)) on = next
  return on
}

/**
 * The part of the morning on the screen, 0 to 2, kept beside the scroll it was
 * at. A page that is loaded again gets its scroll back while the opening is
 * still one screen tall, and there that scroll is somewhere below it.
 */
export function savePlace(place: number) { try { sessionStorage.setItem('morning', `${Math.round(window.scrollY)} ${place}`) } catch { /* storage is off */ } }
/** The part to go back to, or null when the reader is past the opening or somewhere else by now. */
export function savedPlace(): number | null {
  try {
    const [y, place] = (sessionStorage.getItem('morning') ?? '').split(' ').map(Number)
    return Math.abs(y - window.scrollY) < 2 && place < 2 ? place : null
  } catch { return null }
}
