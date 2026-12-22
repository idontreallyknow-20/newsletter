// Issues a reader has kept. Lives in their browser and nowhere else.
const KEY = 'daily-brief-kept'

export function kept(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 500) : []
  } catch { return [] }
}

export function keep(slug: string, on: boolean) {
  try { localStorage.setItem(KEY, JSON.stringify(on ? [slug, ...kept().filter(s => s !== slug)] : kept().filter(s => s !== slug))) } catch { /* private window: it lasts as long as the page */ }
}
