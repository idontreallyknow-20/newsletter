// What was typed on this device and not saved yet. One copy per draft or per
// day, so opening Friday can never write over Thursday's words. A copy goes
// away in two cases only: the same words were saved, or the owner said so.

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
export const keyFor = (language: string, at: { id: number | null; date: string | null }) => `${START}${language}-${at.date ?? (at.id ? `draft-${at.id}` : 'new')}`
export const sameWords = (a: Text, b: Text) => a.subject === b.subject && a.previewText === b.previewText && a.body === b.body && a.writtenBy === b.writtenBy
export const blank = (t: Pick<Text, 'subject' | 'body' | 'previewText'>) => !t.subject.trim() && !t.body.trim() && !t.previewText.trim()

function get<T>(store: Store, key: string): T | null { try { return JSON.parse(store.getItem(key) ?? 'null') as T | null } catch { return null } }

export const read = (store: Store, key: string): Copy | null => { const c = get<Copy>(store, key); return c && !blank(c) ? c : null }
/** Throws when the browser refuses to store anything, so the page can warn before it is closed. */
export const keep = (store: Store, key: string, copy: Copy) => store.setItem(key, JSON.stringify(copy))
export const drop = (store: Store, key: string) => { try { store.removeItem(key) } catch { /* no storage, nothing kept */ } }

/** Copies moved out of the way, newest first. */
export const aside = (store: Store, key: string): Copy[] => get<Copy[]>(store, key + ASIDE) ?? []
export function setAside(store: Store, key: string, copy: Copy) {
  if (!blank(copy)) store.setItem(key + ASIDE, JSON.stringify([copy, ...aside(store, key).filter(c => !sameWords(c, copy))]))
}
export function takeAside(store: Store, key: string): Copy | null {
  const [first, ...rest] = aside(store, key)
  if (rest.length) store.setItem(key + ASIDE, JSON.stringify(rest)); else drop(store, key + ASIDE)
  return first ?? null
}

/** Every other page with unsaved words on this device. */
export function others(store: Store, language: string, current: string): { key: string; copy: Copy }[] {
  const found: { key: string; copy: Copy }[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (!key?.startsWith(`${START}${language}-`)) continue
    const own = key.replace(ASIDE, ''), copy = key.endsWith(ASIDE) ? aside(store, own)[0] : read(store, key)
    if (own !== current && copy && !found.some(f => f.key === own)) found.push({ key: own, copy })
  }
  return found.sort((a, b) => b.copy.at.localeCompare(a.copy.at))
}

/** Older versions kept one copy per language, whatever it was for. */
export function adopt(store: Store, language: string) {
  const old = get<Partial<Copy> & { issueDate?: string | null }>(store, START + language)
  if (!old) return
  const copy: Copy = { id: old.id ?? null, date: old.issueDate ?? null, base: old.id ? new Date(0).toISOString() : null, at: new Date(0).toISOString(), subject: old.subject ?? '', previewText: old.previewText ?? '', body: old.body ?? '', writtenBy: old.writtenBy ?? null }
  try { if (!blank(copy)) { const key = keyFor(language, copy); if (read(store, key)) setAside(store, key, copy); else keep(store, key, copy) } } catch { return }
  drop(store, START + language)
}
