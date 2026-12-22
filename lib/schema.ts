import { pgTable, serial, text, timestamp, integer, boolean, index, jsonb, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const subscribers = pgTable('subscribers', {
  id: serial('id').primaryKey(),
  name: text('name'),
  email: text('email').unique().notNull(),
  // 'pending' | 'active' | 'unsubscribed' | 'archived' | 'bounced' | 'complained'. Only 'active' is ever mailed an issue.
  status: text('status').notNull().default('active'),
  language: text('language').notNull().default('en'),   // 'en' | 'zh'
  frequency: text('frequency').notNull().default('weekly'), // 'weekly' | 'daily' | 'both'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  // Proof of consent: when, and how ('site' | 'confirmed' | 'import' | 'dashboard'). Empty for readers from before this was kept.
  consentAt: timestamp('consent_at'),
  consentSource: text('consent_source'),
  confirmedAt: timestamp('confirmed_at'),
})

/** One edition of a sent issue as it was put right on the site, after the mail went out. */
export interface SiteEdition { subject: string; previewText: string | null; bodyMarkdown: string; writtenBy: string | null; at: string }

export const sentEmails = pgTable('sent_emails', {
  id: serial('id').primaryKey(),
  subject: text('subject').notNull(),
  previewText: text('preview_text'),
  bodyHtml: text('body_html'),
  bodyMarkdown: text('body_markdown'),
  // Chinese edition, when there was one.
  subjectZh: text('subject_zh'),
  previewTextZh: text('preview_text_zh'),
  bodyMarkdownZh: text('body_markdown_zh'),
  // 'owner' | 'ai'. Empty means AI (see lib/byline.ts).
  writtenBy: text('written_by'),
  writtenByZh: text('written_by_zh'),
  // What the site shows instead of the text above (lib/site-copy.ts). Nothing that mails reads it.
  siteCopy: jsonb('site_copy').$type<{ en?: SiteEdition; zh?: SiteEdition }>(),
  slug: text('slug'),
  // Toronto calendar date (YYYY-MM-DD) this issue belongs to. Unique so the
  // daily cron can never send the same issue twice.
  issueDate: text('issue_date'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
  recipientCount: integer('recipient_count'),
  status: text('status').notNull().default('sent'), // 'sending' | 'sent' | 'partial' | 'failed'
  // Same subject, body and audience on the same day: a second click on Send finds the first one.
  sendKey: text('send_key'),
  // Held while a send is running, so two runs never mail at once.
  lockUntil: timestamp('lock_until'),
}, t => ({
  issueDateUq: uniqueIndex('sent_emails_issue_date_uq').on(t.issueDate),
  sendKeyUq: uniqueIndex('sent_emails_send_key_uq').on(t.sendKey),
}))

// One row per reader per issue. The unique index is the promise that nobody
// gets an issue twice; the status is how a failed reader gets it later.
export const deliveries = pgTable('deliveries', {
  id: serial('id').primaryKey(),
  sentEmailId: integer('sent_email_id').notNull(),
  issueDate: text('issue_date'),
  subscriberId: integer('subscriber_id'),
  email: text('email').notNull(),
  language: text('language').notNull().default('en'),
  status: text('status').notNull().default('queued'), // 'queued' | 'sending' | 'sent' | 'failed' | 'skipped'
  // The provider's idempotency key for the request this reader was last in. Kept
  // while we do not know whether that request arrived, so a retry reuses it.
  batchKey: text('batch_key'),
  batchAt: timestamp('batch_at'),
  retryable: boolean('retryable').notNull().default(true),
  providerId: text('provider_id'),
  error: text('error'),
  attempts: integer('attempts').notNull().default(0),
  event: text('event'), // what the provider's webhook said later: 'bounced', 'complained', 'delivered'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, t => ({
  readerUq: uniqueIndex('deliveries_issue_email_uq').on(t.sentEmailId, t.email),
  providerIdx: index('deliveries_provider_idx').on(t.providerId),
}))

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
})

export const webhookEvents = pgTable('webhook_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/** People who were erased, as marks nobody can read back (lib/erase.ts), so that an old list can't bring them back. */
export const erased = pgTable('erased', {
  mark: text('mark').primaryKey(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const drafts = pgTable('drafts', {
  id: serial('id').primaryKey(),
  subject: text('subject'),
  previewText: text('preview_text'),
  bodyMarkdown: text('body_markdown'),
  language: text('language').notNull().default('en'),
  issueDate: text('issue_date'),
  previewSentAt: timestamp('preview_sent_at'),
  skippedAt: timestamp('skipped_at'), // on the English draft: the day is skipped
  // 'owner' | 'ai'. Empty means nobody said: a draft from before this was kept. Write asks.
  writtenBy: text('written_by'),
  // The last time it was saved by hand. Nothing automatic writes over it after that.
  editedAt: timestamp('edited_at'),
  // On the Chinese draft: the English text it goes with (see usable() in lib/byline.ts).
  madeFor: text('made_for'),
  // A draft with no day, once it has been sent by hand.
  usedAt: timestamp('used_at'),
  // The issue that send made, which says when it went and who has it. Written down before the first email leaves.
  sentId: integer('sent_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, t => ({
  issueDateIdx: index('drafts_issue_date_idx').on(t.issueDate, t.language),
  dayUq: uniqueIndex('drafts_day_uq').on(t.issueDate, t.language).where(sql`issue_date >= '2026-12-22'`),
}))

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value'),
})

// One row per cron run so the dashboard can show what happened this morning.
export const sendLog = pgTable('send_log', {
  id: serial('id').primaryKey(),
  job: text('job').notNull(),          // 'generate' | 'send' | 'skip'
  issueDate: text('issue_date'),
  status: text('status').notNull(),    // 'ok' | 'skipped' | 'error'
  message: text('message'),
  detail: text('detail'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export type Subscriber = typeof subscribers.$inferSelect
export type SentEmail = typeof sentEmails.$inferSelect
export type Draft = typeof drafts.$inferSelect
export type Delivery = typeof deliveries.$inferSelect
export type Setting = typeof settings.$inferSelect
export type SendLogRow = typeof sendLog.$inferSelect
