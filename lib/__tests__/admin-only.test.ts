import { describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Every API route the middleware keeps private must also check the session
// itself (lib/admin-only.ts), so a middleware bypass can't reach reader data.
const middleware = readFileSync('middleware.ts', 'utf8')
const publicPrefixes = [...middleware.match(/PUBLIC_API_PREFIXES = \[([\s\S]*?)\]/)![1].matchAll(/'([^']+)'/g)].map(m => m[1])

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return routes(path)
    return name === 'route.ts' ? [path] : []
  })
}

describe('private API routes check the session themselves', () => {
  const all = routes('app/api')
  it('finds the public list and the routes', () => {
    expect(publicPrefixes).toContain('/api/subscribe')
    expect(all.length).toBeGreaterThan(20)
  })
  for (const file of all) {
    const url = '/' + file.replace(/\/route\.ts$/, '').replace(/^app\//, '')
    if (publicPrefixes.some(p => url === p || url.startsWith(p + '/'))) continue
    it(url, () => {
      const source = readFileSync(file, 'utf8')
      const handlers = source.match(/^export (?:async )?function (?:GET|POST|PUT|PATCH|DELETE)\b/gm) ?? []
      const guarded = source.match(/^export (?:async )?function (?:GET|POST|PUT|PATCH|DELETE)\(.*\) \{\n  const denied = await adminOnly\(\)\n  if \(denied\) return denied\n/gm) ?? []
      expect(handlers.length).toBeGreaterThan(0)
      expect(guarded.length).toBe(handlers.length)
    })
  }
})

describe('adminOnly itself', () => {
  const jar = { value: undefined as string | undefined }
  const load = async (state: 'in' | 'out' | 'unsure') => {
    vi.resetModules()
    vi.doMock('next/headers', () => ({ cookies: async () => ({ get: () => (jar.value ? { value: jar.value } : undefined) }) }))
    vi.doMock('@/lib/session', () => ({ COOKIE: 'nhq_session', checkSession: async () => state }))
    return (await vi.importActual<typeof import('@/lib/admin-only')>('@/lib/admin-only')).adminOnly
  }
  it('lets a signed-in dashboard through', async () => {
    expect(await (await load('in'))()).toBeNull()
  })
  it('turns away anyone else with 401', async () => {
    expect((await (await load('out'))())?.status).toBe(401)
  })
  it('says 503 when the database cannot tell', async () => {
    expect((await (await load('unsure'))())?.status).toBe(503)
  })
})
