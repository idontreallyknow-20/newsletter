// Tests call the dashboard's route handlers directly, with no request scope and
// no cookie, so the second session check (lib/admin-only.ts) lets them through
// here. lib/__tests__/admin-only.test.ts checks the real one.
import { vi } from 'vitest'

vi.mock('@/lib/admin-only', () => ({ adminOnly: async () => null }))
