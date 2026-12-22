// Which picture an issue opens on. A fixed rule reads the issue's own headline
// and first lines, so the same issue always gets the same picture, and a subject
// that comes back within a few weeks gets another one from the same shelf.

/** The part that moves: how far it goes (percent of the picture, then degrees), around which point, and whether it stands behind the rest. */
export interface Scene { to: [x: number, y: number, turn: number]; around?: [x: number, y: number]; behind?: true; fades?: true }

export const SCENES = {
  gate: { to: [0, 7, 0], behind: true }, // a chip as a walled city, the gate coming down
  streetcar: { to: [5, 0, 0] }, // somebody running after it with the papers
  queue: { to: [2.4, 0, 0] }, // coats in line at a lit door
  loaf: { to: [-3.4, 0, 0] }, // the baker's whole loaf, and who carries off one slice
  peaks: { to: [2.6, -8, 0] }, // two climbers, one of them sitting down
  racks: { to: [0, 0, 0], fades: true }, // servers with a landlord
  pump: { to: [0, 0, 13], around: [124, 60] },
  balloon: { to: [-4, 9, 0] }, // coming down over the roofs
  ledgers: { to: [0, 0, -4], around: [166, 82] }, // a stack held up by one person
  bank: { to: [4, -8.6, 0] }, // the stairs, one window lit
  vault: { to: [0, 0, 72], around: [172, 66] },
  bridge: { to: [9, 0, 0] }, // a truck between two towers
  crane: { to: [0, 0, -5], around: [118, 24] }, // a house on a hook
  ladder: { to: [0, -5, 0] }, // the low rungs are gone
  island: { to: [-6, 0, 0] }, // everything made on one rock
  clock: { to: [0, 0, 11], around: [170, 66] }, // somebody pushing the hand
  tap: { to: [0, 6, 0] },
  coaster: { to: [0, 0, 9], around: [141, 98] },
  ship: { to: [-7, 0, 0] },
  factory: { to: [-3, -3, 0] }, // everybody going home
} satisfies Record<string, Scene>
export type Cover = keyof typeof SCENES

/** The words that ask for a picture outright. */
const WORDS: Record<Cover, RegExp> = {
  gate: /export (?:control|limit|rule)\w*|stops? selling|ban(?:s|ned)?\b|block(?:s|ed)|sanction\w*|china\b|curbs?\b|allowed/g,
  streetcar: /\blate\b|delay\w*|stall\w*|miss(?:es|ed)\b|overdue|postpone\w*/g,
  queue: /\bjobs?\b|hiring|unemploy\w*|payrolls?|layoffs?/g,
  loaf: /\bworkers\b|wages?\b|\bpay\b|groceries|grocery|\bfood\b|less of it|labour share/g,
  peaks: /\bboth\b|\bhiked\b|wants more|climb\w*|record high/g,
  racks: /data cent\w*|\bservers?\b|\bcloud\b|\bowning\b|\bown\b|\brent(?:s|ing)?\b|nvidia/g,
  pump: /gasoline|\bgas\b|\boil\b|\bfuel\b|energy|\bdrop\b/g,
  balloon: /\binflation\b|\bcpi\b|cool(?:s|ed|ing)?\b|\bfell\b|eas(?:es|ed|ing)\b/g,
  ledgers: /\bdebts?\b|\bbonds?\b|borrow\w*|deficits?|\bcash\b|\bloans?\b/g,
  bank: /\bfed\b|federal reserve|central banks?|set to hike|bank of canada|\bholds?\b/g,
  vault: /\bclosed\b|open weights|open.source|\block(?:s|ed)?\b|cyber\w*|secur\w*|\bbanks\b/g,
  bridge: /cusma|usmca|\bontario factory\b|\bborder\b|trucks?|\b401\b|auto ?(?:makers?|parts)/g,
  crane: /\bhousing\b|\bhomes?\b|\bhouses?\b|condos?|\bmortgages?\b|homebuild\w*|\bgta\b/g,
  ladder: /entry.level|junior|\byouth\b|\byoung\b|first job|graduates?|interns?/g,
  island: /supply chain|one island|semiconductors?|taiwan|tsmc|choke points?|foundry|foundries/g,
  clock: /productivity|\bhours?\b|per hour|\bslow(?:s|er|ing)?\b/g,
  tap: /\bpricing\b|\bcheap\w*|collaps\w*|inference|tokens?\b|\bfree\b|subscriptions?/g,
  coaster: /rate path|households?|round trip|renewals?|volatil\w*|\bswings?\b|sell.?off|stocks? (?:fall|rise|drop|jump)\w*|\bmarkets?\b/g,
  ship: /tariffs?|\btrade\b|shipping|\bports?\b|containers?|imports?|freight/g,
  factory: /factor(?:y|ies)|manufactur\w*|\bplants?\b|\bgdp\b|\bgrowth\b|recession|\boutput\b/g,
}
/** Pictures that can stand in for one another when a subject comes back. */
const SHELVES: Cover[][] = [
  ['balloon', 'pump', 'loaf', 'tap'], ['bank', 'peaks', 'ledgers', 'coaster', 'crane'], ['queue', 'ladder', 'factory', 'loaf'],
  ['racks', 'gate', 'island', 'vault', 'tap'], ['ship', 'bridge', 'factory', 'island'], ['clock', 'factory', 'loaf'], ['streetcar', 'coaster', 'ledgers'],
]
const NAMES = Object.keys(SCENES) as Cover[]

/** Every picture that fits these words, the best first. A word in the headline counts four times one that only the first lines have. */
export function fitting(title: string, lead = ''): Cover[] {
  const t = title.toLowerCase(), l = lead.toLowerCase(), found = (text: string, c: Cover) => [...new Set(text.match(WORDS[c]) ?? [])]
  const own = new Map(NAMES.map(c => { const said = found(t, c); return [c, said.length * 4 + Math.min(3, found(l, c).filter(w => !said.includes(w)).length)] }))
  const top = Math.max(...own.values())
  if (!top) return []
  const first = NAMES.filter(c => own.get(c) === top)
  const beside = (c: Cover) => (first.some(f => f !== c && SHELVES.some(s => s.includes(f) && s.includes(c))) ? 2 : 0)
  return NAMES.map(c => ({ c, n: own.get(c) === top ? top : Math.min(top - 0.5, own.get(c)! + beside(c)) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).map(x => x.c)
}

/** How many issues, and how many days, pass before a picture may come back. */
const REST = 12, DAYS = 60
interface Words { slug: string; date: string; title: string; lead: string }

/**
 * A picture for every issue, by slug. It walks from the oldest to the newest, so
 * what an issue was given never changes when a new one goes out. The long reads
 * choose first and only among themselves. An issue whose words fit nothing is
 * left out, and keeps the plain street.
 */
export function covers(daily: Words[], long: Words[] = []): Map<string, Cover> {
  const out = new Map<string, Cover>(), used: { c: Cover; day: number }[] = []
  const walk = (list: Words[], from: { c: Cover; day: number }[]) => {
    for (const i of [...list].sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug))) {
      const day = Date.parse(i.date) / 864e5, all = fitting(i.title, i.lead)
      const recent = [...from.filter(u => Math.abs(day - u.day) < DAYS), ...used.filter(u => day - u.day < DAYS).slice(-REST)].map(u => u.c)
      const c = all.find(x => !recent.includes(x)) ?? [...all].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b))[0]
      if (c) { out.set(i.slug, c); used.push({ c, day }) }
    }
  }
  walk(long, [])
  const first = used.splice(0)
  walk(daily, first)
  return out
}
