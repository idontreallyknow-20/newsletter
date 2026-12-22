import type { Morning } from '@/lib/morning'

const FROM = 2 * 60, TO = 8 * 60
const x = (m: number) => `${Math.max(0, Math.min(100, (m - FROM) / (TO - FROM) * 100))}%`
const MARK = { done: 'done', next: 'to come', late: 'late', stopped: 'stopped' }

/** The night from 2 to 8. The three things that have to happen, and the sun where it is now. */
export default function Line({ m }: { m: Morning }) {
  return (
    <div className="line" data-state={m.state}>
      <span className="line-track" aria-hidden="true"><i style={{ width: m.now === null ? 0 : x(m.now) }} /></span>
      {m.now !== null && <span className="line-sun" style={{ left: x(m.now) }} aria-hidden="true" />}
      <ol>
        {m.stops.map(s => (
          <li key={s.label} data-mark={s.mark} style={{ left: x(s.at) }}>
            <b>{s.clock}</b><span>{s.label}</span><span className="sr">, {MARK[s.mark]}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
