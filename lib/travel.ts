/**
 * A headline travels from the list into the issue and back again. It has to run
 * before the page is first drawn, so it is a plain script in the document rather
 * than a component. Browsers without page transitions never fire these events.
 */
function travel() {
  const clear = () => document.querySelectorAll<HTMLElement>('[data-travel]').forEach(e => { e.style.viewTransitionName = ''; delete e.dataset.travel })
  const name = (url: string | null | undefined) => {
    clear()
    if (!url) return false
    const path = new URL(url).pathname
    let best: HTMLElement | null = null, size = 0
    document.querySelectorAll<HTMLAnchorElement>('main a[href]').forEach(a => {
      if (a.pathname !== path || a.origin !== location.origin) return
      const el = a.querySelector<HTMLElement>('strong, .day-title') ?? a, r = el.getBoundingClientRect()
      const px = parseFloat(getComputedStyle(el).fontSize)
      if (r.bottom > 0 && r.top < innerHeight && r.width && px > 17 && px > size) { best = el; size = px }
    })
    if (!best) return false
    const el = best as HTMLElement
    el.dataset.travel = ''
    const h = document.querySelector<HTMLElement>('.issue-top h1')
    if (h) { h.style.viewTransitionName = 'none'; h.dataset.travel = '' }
    const over = document.querySelector<HTMLElement>('.scene-sky')
    if (over) { over.style.viewTransitionName = 'none'; over.dataset.travel = '' }
    el.style.viewTransitionName = 'headline'
    // A sheet takes its sky along.
    const sky = el.closest('a')?.querySelector<HTMLElement>('.sky')
    if (sky) { sky.dataset.travel = ''; sky.style.viewTransitionName = 'sky' }
    return true
  }
  type Moving = Record<'ready' | 'finished' | 'updateCallbackDone', Promise<void> | undefined>
  // A quick second click, or a page that takes no part, skips the transition. That is fine, and not an error.
  const quiet = (t: Moving) => [t.ready, t.finished, t.updateCallbackDone].forEach(p => p?.catch(() => {}))
  type Swap = Event & { viewTransition?: Moving | null; activation?: { entry?: { url: string | null }; from?: { url: string | null } } | null }
  addEventListener('pageswap', e => { const s = e as Swap; if (s.viewTransition) { quiet(s.viewTransition); name(s.activation?.entry?.url) } })
  addEventListener('pagereveal', e => {
    const s = e as Swap, nav = (window as { navigation?: { activation?: { from?: { url: string | null } } } }).navigation
    if (!s.viewTransition) { clear(); return }
    if (!document.querySelector('.issue-top')) name(nav?.activation?.from?.url); else clear()
    quiet(s.viewTransition)
    s.viewTransition.finished?.then(clear, clear)
  })
}
export const TRAVEL = `(${travel.toString()})()`
