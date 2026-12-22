// Idempotent schema migration. Every statement is CREATE/ALTER ... IF NOT EXISTS,
// so it is safe to run on every cold start. The cron routes call this before
// touching the database: a deploy that adds a column must never be able to
// break the morning send just because nobody opened /api/setup afterwards.
import { sql } from 'drizzle-orm'
import { clock } from '@/lib/clock'
import { db } from '@/lib/db'
import { errorMessage } from '@/lib/errors'

export const SCHEMA_STATEMENTS = [
  sql`CREATE TABLE IF NOT EXISTS subscribers (
    id serial PRIMARY KEY,
    name text,
    email text UNIQUE NOT NULL,
    status text NOT NULL DEFAULT 'active',
    language text NOT NULL DEFAULT 'en',
    frequency text NOT NULL DEFAULT 'weekly',
    created_at timestamp DEFAULT now() NOT NULL
  )`,
  sql`CREATE TABLE IF NOT EXISTS sent_emails (
    id serial PRIMARY KEY,
    subject text NOT NULL,
    preview_text text,
    body_html text,
    body_markdown text,
    slug text,
    sent_at timestamp DEFAULT now() NOT NULL,
    recipient_count integer,
    status text NOT NULL DEFAULT 'sent'
  )`,
  sql`CREATE TABLE IF NOT EXISTS drafts (
    id serial PRIMARY KEY,
    subject text,
    preview_text text,
    body_markdown text,
    updated_at timestamp DEFAULT now() NOT NULL
  )`,
  sql`CREATE TABLE IF NOT EXISTS settings (
    key text PRIMARY KEY,
    value text
  )`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en'`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS frequency text NOT NULL DEFAULT 'weekly'`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS slug text`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en'`,
  // Daily automation: issue-date keyed drafts/sends, preview + skip state, run log
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS issue_date text`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS preview_sent_at timestamp`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS skipped_at timestamp`,
  sql`CREATE INDEX IF NOT EXISTS drafts_issue_date_idx ON drafts (issue_date, language)`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS issue_date text`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS sent_emails_issue_date_uq ON sent_emails (issue_date) WHERE issue_date IS NOT NULL`,
  sql`CREATE TABLE IF NOT EXISTS send_log (
    id serial PRIMARY KEY,
    job text NOT NULL,
    issue_date text,
    status text NOT NULL,
    message text,
    detail text,
    created_at timestamp DEFAULT now() NOT NULL
  )`,
  // Email hardening: consent record, per-reader deliveries, Chinese edition, shared limits, webhooks.
  // Everything here adds. Nothing drops, renames or rewrites a row.
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS consent_at timestamp`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS consent_source text`,
  sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirmed_at timestamp`,
  // For lib/address.ts. Not unique: an old database may hold one address in two spellings.
  sql`CREATE INDEX IF NOT EXISTS subscribers_plain_email_idx ON subscribers (lower(btrim(email)))`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS subject_zh text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS preview_text_zh text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS body_markdown_zh text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS written_by text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS written_by_zh text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS site_copy jsonb`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS written_by text`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS edited_at timestamp`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS made_for text`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS used_at timestamp`,
  sql`ALTER TABLE drafts ADD COLUMN IF NOT EXISTS sent_id integer`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS send_key text`,
  sql`ALTER TABLE sent_emails ADD COLUMN IF NOT EXISTS lock_until timestamp`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS sent_emails_send_key_uq ON sent_emails (send_key) WHERE send_key IS NOT NULL`,
  sql`CREATE TABLE IF NOT EXISTS deliveries (
    id serial PRIMARY KEY,
    sent_email_id integer NOT NULL,
    issue_date text,
    subscriber_id integer,
    email text NOT NULL,
    language text NOT NULL DEFAULT 'en',
    status text NOT NULL DEFAULT 'queued',
    batch_key text,
    batch_at timestamp,
    retryable boolean NOT NULL DEFAULT true,
    provider_id text,
    error text,
    attempts integer NOT NULL DEFAULT 0,
    event text,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS deliveries_issue_email_uq ON deliveries (sent_email_id, email)`,
  sql`CREATE INDEX IF NOT EXISTS deliveries_provider_idx ON deliveries (provider_id)`,
  sql`CREATE INDEX IF NOT EXISTS deliveries_plain_email_idx ON deliveries (lower(btrim(email)))`,
  sql`CREATE TABLE IF NOT EXISTS rate_limits (
    key text PRIMARY KEY,
    count integer NOT NULL,
    reset_at timestamptz NOT NULL
  )`,
  sql`CREATE TABLE IF NOT EXISTS webhook_events (
    id text PRIMARY KEY,
    type text NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL
  )`,
  sql`CREATE TABLE IF NOT EXISTS erased (
    mark text PRIMARY KEY,
    created_at timestamp DEFAULT now() NOT NULL
  )`,
]

/**
 * One draft per day and language. Only from the day this shipped, so doubles
 * left by an older version cannot stop it. If there are doubles after that day
 * too, the site still works: draftFor() always picks the same one.
 */
const ONE_DRAFT_A_DAY = sql`CREATE UNIQUE INDEX IF NOT EXISTS drafts_day_uq ON drafts (issue_date, language) WHERE issue_date >= '2026-12-22'`

/** Change this whenever SCHEMA_STATEMENTS or DATA_MIGRATIONS change. */
export const SCHEMA_VERSION = '2026-12-22f'

export const DEFAULT_SETTINGS: Array<[string, string]> = [
  ['autosend_enabled', 'false'],
  ['schedule_frequency', 'daily'],
  ['newsletter_name', 'Daily Brief'],
  ['from_name', 'Joseph'],
  // What is in Settings wins over the variable, so the stand-in is only for a site that has neither.
  ...(process.env.FROM_EMAIL ? [] : [['from_email', 'onboarding@resend.dev'] as [string, string]]),
  ['owner_email', process.env.OWNER_EMAIL ?? ''],
]

/**
 * The older version kept an issue's Chinese edition only on the draft. This fills the empty columns of the issues that one
 * sent, and changes nothing else. After a rollback there can be new ones, so it runs on every start as well as once below.
 * This version keeps a list of who got an issue and says who wrote it. One of those without Chinese went out that way on purpose.
 */
const ZH_EDITIONS = sql`UPDATE sent_emails e SET subject_zh = d.subject, preview_text_zh = d.preview_text, body_markdown_zh = d.body_markdown
  FROM (SELECT DISTINCT ON (issue_date) issue_date, subject, preview_text, body_markdown FROM drafts WHERE language = 'zh' AND btrim(body_markdown) <> '' ORDER BY issue_date, updated_at DESC) d
  WHERE d.issue_date = e.issue_date AND e.body_markdown_zh IS NULL AND e.written_by IS NULL AND NOT EXISTS (SELECT 1 FROM deliveries x WHERE x.sent_email_id = e.id)`

// One-off data migrations, keyed so each runs exactly once per database.
// Settings changed later in the dashboard are never overwritten again.
export const DATA_MIGRATIONS: Array<{ key: string; statement: ReturnType<typeof sql> }> = [
  { key: 'zh_editions_2026_12_22', statement: ZH_EDITIONS },
]

async function runDataMigrations() {
  for (const m of DATA_MIGRATIONS) {
    const markerKey = `migration:${m.key}`
    const { rows } = await db.execute(sql`SELECT 1 FROM settings WHERE key = ${markerKey}`)
    if (rows.length > 0) continue
    await db.execute(m.statement)
    await db.execute(sql`INSERT INTO settings (key, value) VALUES (${markerKey}, ${new Date().toISOString()}) ON CONFLICT (key) DO NOTHING`)
  }
}

/** One quick statement, so a cold start on a public route does not run thirty. It fails when a table or column it names isn't there yet. */
async function upToDate(): Promise<boolean> {
  try {
    const { rows } = await db.execute(sql`WITH copied AS (${ZH_EDITIONS}) SELECT value FROM settings WHERE key = 'schema_version'`)
    return (rows[0] as { value?: string } | undefined)?.value === SCHEMA_VERSION
  } catch { return false }
}

async function migrate() {
  if (await upToDate()) return
  for (const statement of SCHEMA_STATEMENTS) await db.execute(statement)
  await db.execute(ONE_DRAFT_A_DAY).catch(err => console.warn('[schema] two drafts for one day, so the one-a-day index was left out:', errorMessage(err)))
  await runDataMigrations()
  await db.execute(sql`INSERT INTO settings (key, value) VALUES ('schema_version', ${SCHEMA_VERSION}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`)
}

let done: Promise<void> | null = null

/**
 * Bring the database up to the current schema. Runs at most once per server
 * instance; a failure resets that so the next request tries again.
 */
export function ensureSchema(): Promise<void> {
  if (!done) {
    // Two servers starting at once can both try to create the same table, and Postgres fails one of them
    // even with IF NOT EXISTS. Every statement can be run again, so the loser waits a moment and does that.
    done = migrate().catch(async () => { await clock.sleep(700); await migrate() }).catch(err => { done = null; throw err })
  }
  return done
}
