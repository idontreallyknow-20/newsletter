import type { ReactNode } from 'react'

/**
 * Holds the page's shape while something loads, then hands over in place: the
 * content sits in the same grid cell, so nothing jumps when it arrives.
 */
export default function Skeleton({ ready, rows = 4, label = 'Loading', children, height = 56 }: { ready: boolean; rows?: number; label?: string; children: ReactNode; height?: number }) {
  return (
    <div className="k-skeleton" data-ready={ready || undefined} aria-busy={!ready}>
      <div className="k-skeleton-bones" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => <span key={i} style={{ height, ['--i' as string]: i }}><i style={{ width: `${[62, 48, 71, 55, 66][i % 5]}%` }} /><i style={{ width: `${[18, 24, 15, 21, 17][i % 5]}%` }} /></span>)}
      </div>
      <p className="sr" role="status">{ready ? '' : label}</p>
      {ready && <div className="k-skeleton-content">{children}</div>}
    </div>
  )
}
