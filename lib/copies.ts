// What was typed on this device and not saved yet. One copy per draft or per
// day, so opening Friday can never write over Thursday's words, and one per
// tab, so two tabs on Friday never write over each other's. A copy goes away
// in two cases only: the same words were saved, or the owner said so.

export interface Text { subject: string; previewText: string; body: string; writtenBy: 'owner' | 'ai' | null }
export interface Copy extends Text {
  id: number | null
  date: string | null
  /** updatedAt of the version it was typed on. The server refuses the save if there is a newer one. */
  base: string | null
  at: string
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

const START = 'brief-write-', ASIDE = ':aside'
export const keyFor = (language: string, at: { id: number | null; date: string | null }, tab = '') => `${START}${language}-${at.date ?? (at.id ? `draft-${at.id}` : 'new')}${tab && `~${tab}`}`
/** The draft or day a key is for, whatever the tab. */
export const pageOf = (key: string) => key.replace(ASIDE, '').replace(/~.*$/, '')
const tabOf = (key: string) => /~(.*)$/.exec(key)?.[1] ?? ''
/** Spaces and line ends around the words are cut off when they are saved, so they make no difference here. */
export const sameWords = (a: Text, b: Text) => a.subject.trim() === b.subject.trim() && a.previewText.trim() === b.previewText.trim() && a.body.trim() === b.body.trim() && a.writtenBy === b.writtenBy
export const blank = (t: Pick<Text, 'subject' | 'body' | 'previewText'>) => !t.subject.trim() && !t.body.trim() && !t.previewText.trim()

function get<T>(store: Store, key: string): T | null { try { return JSON.parse(store.getItem(key) ?? 'null') as T | null } catch { return null } }

export const read = (store: Store, key: string): Copy | null => { const c = get<Copy>(store, key); return c && !blank(c) ? c : null }
/** Throws when the browser refuses to store anything, so the page can warn before it is closed. */
export const keep = (store: Store, key: string, copy: Copy) => store.setItem(key, JSON.stringify(copy))
export const drop = (store: Store, key: string) => { try { store.removeItem(key) } catch { /* no storage, nothing kept */ } }

/** Copies moved out of the way, newest first. They belong to the draft, not to a tab. */
export const aside = (store: Store, key: string): Copy[] => get<Copy[]>(store, pageOf(key) + ASIDE) ?? []
export function setAside(store: Store, key: string, copy: Copy) {
  if (!blank(copy)) store.setItem(pageOf(key) + ASIDE, JSON.stringify([copy, ...aside(store, key).filter(c => !sameWords(c, copy))]))
}
export function takeAside(store: Store, key: string): Copy | null {
  const [first, ...rest] = aside(store, key)
  if (rest.length) store.setItem(pageOf(key) + ASIDE, JSON.stringify(rest)); else drop(store, pageOf(key) + ASIDE)
  return first ?? null
}

interface Found { key: string; copy: Copy }
const keys = (store: Store, start: string) => Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => !!k?.startsWith(start))
const newest = (a: Found, b: Found) => b.copy.at.localeCompare(a.copy.at)

/** Every other draft with unsaved words on this device. */
export function others(store: Store, language: string, current: string): Found[] {
  const found: Found[] = keys(store, `${START}${language}-`).filter(k => pageOf(k) !== pageOf(current))
    .flatMap(key => { const copy = key.endsWith(ASIDE) ? aside(store, key)[0] : read(store, key); return copy ? [{ key: pageOf(key), copy }] : [] }).sort(newest)
  return found.filter((f, i) => found.findIndex(o => o.key === f.key) === i)
}

/** The same draft's words from other tabs, newest first. */
export const elsewhere = (store: Store, key: string): Found[] => keys(store, pageOf(key))
  .filter(k => k !== key && !k.endsWith(ASIDE) && pageOf(k) === pageOf(key)).flatMap(k => { const copy = read(store, k); return copy ? [{ key: k, copy }] : [] }).sort(newest)

/**
 * The words to put back on screen for this tab: its own, or else the newest of
 * a tab that is gone. Those move here, and older ones are set aside, so each is
 * offered once. A tab that is still open keeps its words to itself.
 */
export function pickUp(store: Store, key: string, open: ReadonlySet<string>): Copy | null {
  const own = read(store, key), left = elsewhere(store, key).filter(f => !open.has(tabOf(f.key)))
  const mine = own ?? left[0]?.copy ?? null
  // Oldest first, so the newest ends up on top. Each is written in its new place before the old one goes.
  for (const f of [...left].reverse()) {
    if (f.copy === mine) keep(store, key, mine)
    else if (mine && !sameWords(f.copy, mine)) setAside(store, key, f.copy)
    drop(store, f.key)
  }
  return mine
}

/** These words were saved. Every copy that says the same can go, in any tab. One that says something else stays. */
export function saved(store: Store, key: string, words: Text) {
  for (const k of keys(store, pageOf(key))) {
    if (pageOf(k) !== pageOf(key) || k.endsWith(ASIDE)) continue
    const copy = read(store, k)
    if (copy && sameWords(copy, words)) drop(store, k)
  }
  const waiting = aside(store, key), rest = waiting.filter(c => !sameWords(c, words))
  if (rest.length < waiting.length) { if (rest.length) store.setItem(pageOf(key) + ASIDE, JSON.stringify(rest)); else drop(store, pageOf(key) + ASIDE) }
}

const TAB = 'brief-tab', LOCK = 'brief-tab-'
let claimed: Promise<string> | null = null
/**
 * This tab's name. It survives a reload. A duplicated tab starts with the name
 * of the one it came from, so each holds a lock on its name while it is open,
 * and the second one picks another.
 */
export const thisTab = (): Promise<string> => claimed ??= claim()
async function claim(): Promise<string> {
  let name = ''
  try { name = sessionStorage.getItem(TAB) ?? '' } catch { /* no storage */ }
  for (;;) {
    name ||= Math.random().toString(36).slice(2, 10)
    const free = await new Promise<boolean>(done => {
      if (!navigator.locks) { done(true); return }
      navigator.locks.request(LOCK + name, { ifAvailable: true }, lock => { done(!!lock); return lock ? new Promise(() => {}) : undefined }).catch(() => done(true))
    })
    if (free) break
    name = ''
  }
  try { sessionStorage.setItem(TAB, name) } catch { /* no storage */ }
  return name
}
/** The names of the tabs that are open now. */
export async function openTabs(): Promise<Set<string>> {
  try { return new Set((await navigator.locks.query()).held?.flatMap(l => l.name?.startsWith(LOCK) ? [l.name.slice(LOCK.length)] : [])) } catch { return new Set() }
}

/** Older versions kept one copy per language, whatever it was for. */
export function adopt(store: Store, language: string) {
  const old = get<Partial<Copy> & { issueDate?: string | null }>(store, START + language)
  if (!old) return
  const copy: Copy = { id: old.id ?? null, date: old.issueDate ?? null, base: old.id ? new Date(0).toISOString() : null, at: new Date(0).toISOString(), subject: old.subject ?? '', previewText: old.previewText ?? '', body: old.body ?? '', writtenBy: old.writtenBy ?? null }
  try { if (!blank(copy)) { const key = keyFor(language, copy); if (read(store, key)) setAside(store, key, copy); else keep(store, key, copy) } } catch { return }
  drop(store, START + language)
}
