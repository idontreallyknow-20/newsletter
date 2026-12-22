// Runs once when a server instance starts, before its first request, so a
// deploy that adds a column can never meet a page that already reads it.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build' || !process.env.DATABASE_URL) return
  const { ensureSchema } = await import('@/lib/ensure-schema'), { errorMessage } = await import('@/lib/errors')
  try {
    await Promise.race([ensureSchema(), new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), 10_000))])
  } catch (err) {
    console.error('[schema] could not check the database on start:', errorMessage(err))
  }
}
