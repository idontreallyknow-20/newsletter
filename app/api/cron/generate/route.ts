export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts } from '@/lib/schema'
import { evaluateSend, getIssueDate, NEWSLETTER_TZ } from '@/lib/schedule'
import {
  extractText, parseIssue, usedWebSearch, topicFor,
  issueSystemPrompt, issueUserPrompt,
} from '@/lib/generation'
import { translateIssue } from '@/lib/translate'
import { cronAuthorized, jobRan, loadSettings, senderFrom, logRun, notifyOwner, errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { queuedFromGitHub } from '@/lib/queue'
import { aiDrafts, hasText } from '@/lib/byline'
import { sendOwnerPreview } from '@/lib/preview'
import { draftFor, placeAiChinese, placeAiDraft, sentOn, written } from '@/lib/drafts'
import { reportMissedDay } from '@/lib/missed'

const GENERATE_MODEL = 'claude-opus-5'
// Vercel caps this route at maxDuration. Every network call below takes its
// timeout from the time left, so a slow search can never starve the preview.
const BUDGET_MS = 55_000
const SEARCH_MS = 28_000
const FALLBACK_MS = 15_000
const TRANSLATE_MIN_MS = 12_000

function remaining(started: number) { return BUDGET_MS - (Date.now() - started) }

async function writeIssue(client: Anthropic, opts: { newsletterName: string; dateLabel: string; topic: string; started: number }) {
  const { newsletterName, dateLabel, topic, started } = opts
  const system = issueSystemPrompt(newsletterName)

  // First attempt: grounded in that morning's news via server-side web search.
  try {
    const res = await client.messages.create({
      model: GENERATE_MODEL,
      max_tokens: 4000,
      system,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      tools: [{
        type: 'web_search_20260209',
        name: 'web_search',
        max_uses: 3,
        user_location: { type: 'approximate', city: 'Toronto', country: 'CA', timezone: NEWSLETTER_TZ },
      }],
      messages: [{ role: 'user', content: issueUserPrompt({ dateLabel, topic, withSearch: true }) }],
    }, { timeout: Math.min(SEARCH_MS, Math.max(5_000, remaining(started) - FALLBACK_MS - 5_000)), maxRetries: 0 })

    const text = extractText(res.content)
    const okStop = res.stop_reason === 'end_turn' || res.stop_reason === 'stop_sequence'
    if (okStop && text.length > 400) {
      return { text, searched: usedWebSearch(res.content), model: GENERATE_MODEL }
    }
    console.warn('[generate] search attempt unusable, stop_reason=', res.stop_reason, 'len=', text.length)
  } catch (err) {
    console.warn('[generate] search attempt failed:', errorMessage(err))
  }

  // Fallback: no tools, and the prompt forbids invented citations.
  const res = await client.messages.create({
    model: GENERATE_MODEL,
    max_tokens: 3000,
    system,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: issueUserPrompt({ dateLabel, topic, withSearch: false }) }],
  }, { timeout: Math.min(FALLBACK_MS, Math.max(5_000, remaining(started) - 5_000)), maxRetries: 0 })
  if (res.stop_reason === 'refusal') throw new Error('Model refused to write the issue')
  const text = extractText(res.content)
  if (text.length < 200) throw new Error(`Generated issue too short (${text.length} chars)`)
  return { text, searched: false, model: GENERATE_MODEL }
}

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const started = Date.now()
  const issueDate = getIssueDate()
  let s: Record<string, string> = {}
  try {
    // Idempotent. A deploy that adds a column must not be able to break the morning.
    await ensureSchema()
    await jobRan()
    s = await loadSettings()
    const { newsletterName } = senderFrom(s)
    await reportMissedDay(s, issueDate)

    // Sent by hand during the night. A preview now would announce a send that isn't coming.
    if (await sentOn(issueDate)) return NextResponse.json({ skipped: true, reason: 'already_sent', issueDate })

    const existing = await draftFor(issueDate, 'en')
    if (hasText(existing?.bodyMarkdown) && existing?.previewSentAt) {
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: 'Draft and preview already exist for today' })
      return NextResponse.json({ skipped: true, reason: 'already_generated', issueDate })
    }

    // Would a good draft go out this morning at all? If not, nobody needs a warning that there isn't one.
    const plan = evaluateSend({ settings: s, issueDate, alreadySent: false, draft: { bodyMarkdown: 'x', previewSentAt: new Date(), skippedAt: existing?.skippedAt } })
    const quiet = plan.ok ? null : plan.reason
    if (quiet === 'not_send_day' && !hasText(existing?.bodyMarkdown)) {
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: 'not_send_day' })
      return NextResponse.json({ skipped: true, reason: 'not_send_day', issueDate })
    }

    // Nobody wrote one, so take the AI draft from the repo's queue folder, unless AI drafts are off.
    const ai = aiDrafts(s)
    if (ai && !hasText(existing?.bodyMarkdown)) {
      const gh = await queuedFromGitHub(issueDate, 'en')
      if (gh) {
        const ghZh = await queuedFromGitHub(issueDate, 'zh')
        if (await placeAiDraft(issueDate, gh, ghZh)) await logRun({ job: 'generate', issueDate, status: 'ok', message: `Picked up queue/${issueDate}.en.json from GitHub${ghZh ? ' plus the Chinese edition' : ''}` })
      }
    }

    // Read again: GitHub took a while, and the owner may have saved one meanwhile.
    const today = await draftFor(issueDate, 'en')

    // You stopped this day. The draft is there if you change your mind, and putting the day back on mails you the preview.
    if (today?.skippedAt) {
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: 'skipped' })
      return NextResponse.json({ skipped: true, reason: 'skipped', issueDate })
    }

    // No API key (or AI drafts are off) and nothing queued on GitHub: say so. A draft
    // saved without a day stays where it is, because nobody said it was for today.
    const key = ai ? process.env.ANTHROPIC_API_KEY : undefined
    if (!hasText(today?.bodyMarkdown) && !key) {
      const [loose] = await db.select({ subject: drafts.subject }).from(drafts)
        .where(and(eq(drafts.language, 'en'), isNull(drafts.issueDate), isNull(drafts.usedAt), sql`COALESCE(${drafts.writtenBy}, '') <> 'ai'`, written(drafts.bodyMarkdown),
          // The older version never marked a loose draft as sent.
          sql`NOT EXISTS (SELECT 1 FROM sent_emails e WHERE e.status <> 'failed' AND btrim(e.body_markdown) = btrim(${drafts.bodyMarkdown}))`))
        .orderBy(desc(drafts.updatedAt)).limit(1)
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: ai ? 'No draft for today and no API key to write one' : 'You didn’t write one, and AI drafts are off' })
      if (!quiet) await notifyOwner(s, `[Daily Brief] Nothing queued for ${issueDate}`,
        `No issue is queued for today, so nothing will be sent.\n\nTo send one this morning, write it at ${senderFrom(s).baseUrl}/compose/en?date=${issueDate}. Saved before 7:00 it goes out on its own. After that, press Send now on the same page.${loose ? `\n\nYou have a saved draft with no date, "${loose.subject || 'Untitled'}". It only goes out if you give it one.` : ''}${ai ? `\n\nThe AI writer should have left a draft as the fallback and didn't: queue/${issueDate}.en.json isn't on GitHub. Check that its nightly task still runs.` : ''}`)
      return NextResponse.json({ skipped: true, reason: 'no_draft', issueDate })
    }

    const client = key ? new Anthropic({ apiKey: key }) : null

    const dateLabel = new Date().toLocaleDateString('en-CA', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: NEWSLETTER_TZ,
    })

    let en = today && hasText(today.bodyMarkdown)
      ? { subject: today.subject || newsletterName, bodyMarkdown: today.bodyMarkdown, previewText: today.previewText || '', writtenBy: today.writtenBy }
      : null
    let searched = false

    if (!en) {
      if (!client) throw new Error('No draft for today and ANTHROPIC_API_KEY is not set')
      const topic = topicFor(issueDate)
      const written = await writeIssue(client, { newsletterName, dateLabel, topic, started })
      searched = written.searched
      en = { ...parseIssue(written.text, `${newsletterName}, ${dateLabel}`), writtenBy: 'ai' }
      const placed = await placeAiDraft(issueDate, en, null)
      if (!placed) {
        // The owner saved one while the model was writing. Theirs is the issue.
        const own = await draftFor(issueDate, 'en')
        if (own && hasText(own.bodyMarkdown)) en = { subject: own.subject || newsletterName, bodyMarkdown: own.bodyMarkdown, previewText: own.previewText || '', writtenBy: own.writtenBy }
      }

      // Chinese edition, written now if there is time. Otherwise the send
      // route translates on the fly for Chinese readers.
      if (placed && remaining(started) > TRANSLATE_MIN_MS + 5_000) {
        try {
          const zh = await translateIssue(client, en.subject, en.bodyMarkdown, Math.min(20_000, remaining(started) - 5_000))
          await placeAiChinese(issueDate, zh, en.bodyMarkdown)
        } catch (err) {
          console.error('[generate] zh translation deferred to send time:', errorMessage(err))
        }
      }
    }

    // Preview to the owner. Sending is refused until this succeeds.
    const { to: ownerEmail } = await sendOwnerPreview({ settings: s, issueDate, issue: en })

    await logRun({
      job: 'generate', issueDate, status: 'ok',
      message: `Draft ready, preview sent to ${ownerEmail}`,
      detail: { subject: en.subject, searched, model: client ? GENERATE_MODEL : 'hand-written', elapsedMs: Date.now() - started },
    })
    return NextResponse.json({ ok: true, issueDate, subject: en.subject, searched, previewSentTo: ownerEmail })
  } catch (err) {
    const message = errorMessage(err)
    console.error('[generate] failed:', message)
    await logRun({ job: 'generate', issueDate, status: 'error', message })
    await notifyOwner(s, `[Daily Brief] Generation failed for ${issueDate}`,
      await draftFor(issueDate, 'en').then(d => hasText(d?.bodyMarkdown)).catch(() => false)
        ? `Today's issue is saved, but your preview could not be sent, so the issue is on hold.\n\nError: ${message}\n\nOpen ${senderFrom(s).baseUrl}/preview and press "Email me this". If that works before the last run of the morning, it goes out on its own.`
        : `This morning's issue was not generated.\n\nError: ${message}\n\nNothing will be sent today unless you write and send an issue from the dashboard.`)
    return NextResponse.json({ error: 'Generation failed', message, issueDate }, { status: 500 })
  }
}
