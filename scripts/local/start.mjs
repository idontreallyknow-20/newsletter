// npm run local: the whole site on this machine with a throwaway database, a
// fake mailbox and fake readers. No accounts, no keys, nothing leaves.
import { spawn } from 'node:child_process'
import { startLocalDb } from './neon.mjs'
import { startLocalMail } from './mail.mjs'
import { seed } from './seed.mjs'

const mode = process.argv.includes('--built') ? 'start' : 'dev'
const port = process.env.PORT || '3000'
const { pg } = await startLocalDb()
await startLocalMail()

const env = {
  ...process.env,
  DATABASE_URL: 'postgresql://local:local@localhost.local/brief',
  DATABASE_LOCAL_ENDPOINT: `http://127.0.0.1:${process.env.LOCAL_DB_PORT || 4444}/sql`,
  RESEND_API_KEY: 're_local', RESEND_BASE_URL: `http://127.0.0.1:${process.env.LOCAL_MAIL_PORT || 4445}`,
  FROM_EMAIL: 'brief@example.com', OWNER_EMAIL: 'owner@example.com',
  CRON_SECRET: 'local-cron', EMAIL_TOKEN_SECRET: 'local-token-secret-0123456789abcdef', DASHBOARD_PASSWORD: 'local',
  NEXT_PUBLIC_BASE_URL: `http://localhost:${port}`,
}
const child = spawn('npx', ['next', mode, '-p', port], { env, stdio: 'inherit' })
child.on('exit', c => process.exit(c ?? 0))

// The app creates its own tables on the first cron call, so trigger the
// generate job once with nothing to do, then fill the tables.
for (let i = 0; i < 60; i++) {
  await new Promise(r => setTimeout(r, 1000))
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/cron/send`, { headers: { authorization: 'Bearer local-cron' } })
    if (r.status === 200) break
  } catch { /* still starting */ }
}
const n = await seed(pg)
console.log(`\nseeded ${n} issue files and 24 fake readers. Dashboard password: local\n`)
