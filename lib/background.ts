// Work that must not hold up, or change the timing of, a response.
import { after } from 'next/server'
import { errorMessage } from '@/lib/errors'

const pending = new Set<Promise<void>>()

export function background(label: string, job: () => Promise<unknown>) {
  const run = async () => {
    try { await job() } catch (err) { console.error(`[${label}]`, errorMessage(err)) }
  }
  try {
    after(run) // Vercel keeps the function alive until this finishes
  } catch {
    // Outside a request (tests, scripts) there is nothing to be "after".
    const p: Promise<void> = run().finally(() => { pending.delete(p) })
    pending.add(p)
  }
}

export async function settled() {
  while (pending.size) await Promise.all(Array.from(pending))
}
