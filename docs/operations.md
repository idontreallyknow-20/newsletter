# Operations

How the daily send works, how to configure it, and what each page does. For a quick start, see the [README](../README.md).

## How a morning works

Everything is keyed by the **issue date**, the calendar day in `America/Toronto`. The cron jobs ask the database whether today's step is done, so running one twice does nothing. The send also waits for 7:00 AM in Toronto.

| UTC | Toronto (summer / winter) | Route | What happens |
|---|---|---|---|
| 09:00 | 5:00 / 4:00 AM | `/api/cron/generate` | If you wrote today's issue, it uses yours and never replaces it. If nobody did and **If you don't write one** is on (Schedule page, setting `ai_drafts`), it takes the queue file from GitHub, or drafts one when `ANTHROPIC_API_KEY` is set. Either way it emails a **preview to you** with a one-tap *Skip today's send* link. It does nothing on a day that isn't a send day, and mails nothing for a day you stopped or an issue you already sent by hand. |
| on commit | any time | `/api/cron/preview` | Triggered by GitHub Actions when the Routine commits `queue/<date>.en.json`: stores the draft and emails the preview immediately. It leaves an issue you wrote alone. |
| 11:00 | 7:00 / 6:00 AM | `/api/cron/send` | Summer: sends to subscribers, unless autosend is off, today is skipped, or it already went out. If your preview never reached you, this run only mails it to you again. Winter: too early, does nothing. |
| 12:00 | 8:00 / 7:00 AM | `/api/cron/send` | Winter: the send. Summer: only reaches readers the first run missed. |
| 13:00 | 9:00 / 8:00 AM | `/api/cron/send` | Only reaches readers the earlier runs missed, or sends if they never ran. Vercel may start it as late as 13:59 UTC. From 14:00 UTC no run is left, and Today offers **Send now** instead of saying it is on its way. |

After noon in Toronto nothing sends on its own. The issue is held and you get an email. If no send job ran at all, the next morning's generate job tells you. Yesterday's issue is never sent today.

Safety rails:

- A unique index on `sent_emails.issue_date` means one issue a day. `deliveries` has one row per reader per issue, also unique, so nobody gets an issue twice.
- Every request to Resend carries an idempotency key that is saved first. If the server dies or the answer is lost, the next run repeats the same request and Resend does not mail anyone again.
- A failed reader stays marked as missed. The later runs, or `POST /api/send/retry` with `{"issueDate":"YYYY-MM-DD"}` or `{"id":n}`, reach only those readers, and only if they are still on the list. If nobody has the issue yet, they get the draft as it is saved now, if you saved it yourself or its preview reached you. If somebody has it, the others get the same text, and the answer says so when you changed the draft or fixed the page on the site since. `GET /api/deliveries?issueDate=` lists them.
- When a run reaches nobody, the next one checks everything again (the schedule, AI drafts, a stop, the preview) and sends the issue as it is saved by then: both editions, their preview lines and who wrote them. Once some readers have it, the rest get it too, unless you stop the day or turn automatic sending off. Both are checked again before every batch of 100. A run that died before its first email counts as one of those. About a minute and a half later the day can be stopped or its text changed.
- You can stop an issue that is halfway out, with the Skip link or on Today. The answer says how many readers have it already. The batch on its way at that moment still arrives, and nothing after it. **Send to those who missed it** still works, because you press it yourself.
- An issue that no reader was mailed, because nobody on the list gets that day's, is marked as sent, and you get an email that says so.
- When Resend refuses a whole batch (a from address it doesn't know, for example), or every mail in it for something that isn't the reader's address, those readers stay in line. The next run, **Send now** and the retry button all reach them once the cause is fixed. A refused address is named in the mail to you about that issue, and marked in Readers with the day it was last tried. If a later run that morning has something else to tell you, that mail names the address again. The next mornings don't. It isn't sent new issues. For a typo, unsubscribe it there and add the right one. If the address is right, the button on the issue that missed it tries it again, and once that works it gets issues as before. So does a reader who presses the button in a confirmation or come-back mail after the refusal: the address works. It doesn't make the day a missed one.
- A run mails you about readers without the issue only if it has something new to say: another error, other numbers, or that it was the last run of the morning.
- When Resend may have taken a batch but no answer came back, the issue counts as one those readers may have. Today, Sent and the alerts say that, and never that it reached nobody. The next run asks again with the same key, so nobody gets it twice. The text can't change from then on: Write says how many may have it and doesn't save over it, and **Fix it on the site** keeps your correction for the page, which comes up once an answer says that the issue is out. Should a changed draft be there all the same, it isn't used, and you get one mail with its text.
- A batch that never got an answer keeps its key until Resend takes it or the key expires. A later "too many requests" or "out of quota" says nothing about whether the first try arrived.
- Nobody gets the same text twice in a week. A batch nobody answered counts as a copy they may have. It is checked when the list is made and again before each retry. An issue that reached nobody blocks nothing. Spaces and line ends don't make it a new text. Issues sent before deliveries were recorded count too: everyone who was on the list then is left out, however long ago it was.
- After about a day Resend forgets the keys. A batch that never got an answer is then reported as "unknown" and not repeated, because those readers may already have it.
- A preview Resend refuses does not count as delivered, so it does not arm the send. Nor does one your own inbox sends back: the webhook logs it, Today says so, and the issue is held until a preview reaches you.
- Nothing goes out that you had no chance to stop. If the preview never reached you, the first run of the morning mails it again, tells you once, and sends nothing. The next run sends the issue unless you stop it. A run that starts less than 15 minutes later waits as well. If it was the last run, the issue stays until you press **Send now**, and the next morning you hear that the day was missed. The link in that mail opens the day in Write, where you can send it as that day's issue or give it another day. A missing preview only counts as a hold once the preview job of that day is over (10:00 UTC): something written the night before is ready, not held. If you replace the story, the old preview no longer counts. Saving after the preview job has run mails you a new one, and so does queueing a draft or putting a stopped day back on. If you save while a preview is on its way, that preview doesn't count for your new text.
- An issue an older version of the site left half sent has no list of who got it. Nobody is mailed again, and you hear about it once.
- Autosend has a kill switch on the Settings and Schedule pages.
- Every run is written to `send_log` and shown on the dashboard. Failures email you. When the from address in Settings is refused, the alert is sent once more from `FROM_EMAIL`, and Today says what was refused until a mail to you goes through. When the database can't be reached, one alert a day goes to `OWNER_EMAIL`.
- A morning when no job runs can't email you. With automatic sending on, Today says so once 26 hours have passed since the last run of the preview or send job.

Vercel Hobby crons are UTC only and [can fire anywhere inside the hour](https://vercel.com/docs/cron-jobs/usage-and-pricing), so an issue can land between 7:00 and 7:59. If you want the send at exactly 7:00 AM Toronto year-round, add a free [cron-job.org](https://cron-job.org) job for `GET https://www.dailybriefhq.com/api/cron/send` at 07:00 `America/Toronto` with the header `Authorization: Bearer <CRON_SECRET>`. The idempotency above makes the extra trigger harmless.

## Who wrote it

Every issue and every Chinese edition remembers who wrote it, in `written_by` (`owner`, `ai`, or empty when nobody ever said). The Write page asks: **I wrote this** or **AI drafted this**. Readers see it on the issue, in the email footer and in the page's structured data:

| Written by | Readers see |
|---|---|
| You, both editions | By Joseph Leung |
| You, Chinese translated by AI | By Joseph Leung, translated with AI |
| AI | Drafted overnight with AI. Emailed to Joseph Leung before it went out. |
| AI, Chinese written by you | The Chinese email names both: AI drafted the English, Joseph Leung wrote the Chinese. |

Your own draft always wins. Nothing automatic writes over a draft you saved or edited, or one with no known author. That check is inside the database update, so a save that lands while an import is running still wins.

A Chinese edition goes out only with the story it was made for. The AI's Chinese is set aside when the English becomes another story, and comes back if you restore it (`drafts.made_for` holds the English it goes with). Chinese you wrote yourself always goes out. `POST /api/drafts/queue` takes Chinese only after the English for that day, and only when that English is an AI draft. Otherwise it answers 409 with `english_first` or `owner_wrote_it`.

A subject with no text is not an issue. It can't replace an AI draft that has text, and if the AI draft comes later, your subject is kept as a draft with no day.

Drafts and issues from before this existed have an empty `written_by`. Readers see them labelled as AI drafts. For a draft, the Write page asks who wrote it.

## Writing and sending by hand

- **Write** opens on the next send day that has no issue yet, and shows the date. A draft saved with no date is never picked up by the morning job. It goes out only when you give it a day or press **Send now**, and is then marked as sent. An edit doesn't take that mark away. Sending it again, or giving it a day, first says when it went out (and so does any draft with the story of an issue from the last week) and to how many readers, and the server refuses without your yes to that send (`again` in `POST /api/send` and `POST /api/drafts` holds its time).
- Words you haven't saved are kept on that device, one copy per tab for each day or draft, and offered when you come back, also after signing in again. A copy goes away only once the same words are saved.
- If the draft changed on another device, Save stops and asks: look at the other one, or save over it. Saving yours for another day is possible too, but if both are the same story, readers get it twice. Saving words that are there already is never a conflict.
- A loose draft you give to a day that has one trades places with it, so neither text is lost.
- **Fix it on the site** shows on a day whose issue is out. It changes the page in the archive, in the language you're editing, and mails nobody (`POST /api/history/fix`). What was mailed stays as it was in `sent_emails`; the corrected words are in its `site_copy` column. An older version doesn't read that column and shows the text that was mailed.
- **Send now** saves first and sends what was saved. For today it goes to the same readers as the morning run, both editions, once. If today's issue is already out, another text is refused. It also ends a stop on that day, so the later runs can finish what it started.
- Saving your own issue for a day you had stopped puts the day back on, and says so.

## Drafting the issue with a Claude Routine (no API key)

This is the fallback for a morning you don't write.

A scheduled Claude Code Routine writes tomorrow's issue on a claude.ai subscription and commits it to `queue/YYYY-MM-DD.en.json` (and `.zh.json`) on the **`queue` branch**. The files go to the repository named in `QUEUE_REPO`, `idontreallyknow-20/newsletter` unless you set it. The 5 AM cron fetches the file from `raw.githubusercontent.com` (checking `queue`, then `main`), previews it to the owner, and the 7 AM cron sends it. See `queue/README.md` for the file shape.

The Routine needs the repository attached to it, otherwise its sandbox has no checkout and a token scoped to nothing. Writing the file through the GitHub API rather than `git push` avoids needing a checkout at all. The `queue` branch is deliberate: `vercel.json` deploys `main` only, so nightly commits never trigger a production build.

**Instant preview.** `.github/workflows/preview.yml` runs on every push to the `queue` branch that touches `queue/*.en.json`. It calls `POST /api/cron/preview?date=<DATE>` (bearer `CRON_SECRET`), which stores the file as that day's draft and emails the preview to the owner within a minute or two of the commit, instead of waiting for 5 AM. Add `CRON_SECRET` as a repository secret (Settings, Secrets and variables, Actions) with the same value as on Vercel. The Routine runs at 2:41 AM Toronto time, all year, so the commit is in place well before the preview job, which starts at 4:00 AM in winter and 5:00 AM in summer. On **March 14, 2027** the clocks jump from 2:00 to 3:00 AM, so 2:41 never comes. The Routine may then run an hour off or not at all. Write that day's issue yourself the evening before, or check at 6:00 AM that the preview is in your inbox. If it isn't, open Today and press **Pick it up** if the draft is on GitHub, or write one before 7:00. The site's own jobs run on UTC and aren't affected. The prompt to paste into the Routine is in `docs/routine-prompt.md`.

**Read the preview any time.** The dashboard's **Preview** page (`/preview`) lists every issue queued for today or later, from the database and from files on GitHub that have not been imported yet, rendered with the real email template in English and Chinese. From there you can email yourself the preview again, skip or restore a day, or import a GitHub file on the spot.

There is also `POST /api/drafts/queue` (bearer `CRON_SECRET`, same JSON plus `"language"` and an optional `"issueDate"`, otherwise the next morning without an issue) for any machine that can reach the site directly. Claude's sandboxes cannot; `www.dailybriefhq.com` is blocked by their egress policy, which is why the hand-off goes through GitHub.

## Environment variables (Vercel, Production)

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Neon connection string |
| `RESEND_API_KEY` | Resend API key |
| `FROM_EMAIL` | Sender address on a domain verified in Resend (the Settings page value overrides this). Alerts fall back to it, so keep one here that works |
| `OWNER_EMAIL` | Where previews, test sends, and failure alerts go (Settings page overrides) |
| `ANTHROPIC_API_KEY` | Optional. Morning draft generation and translation. Needs pay-as-you-go API credit, a claude.ai subscription does not cover it. Without the key, you write the issue on the Write page the evening before. |
| `QUEUE_REPO` | Optional. `owner/name` of the public repository with the `queue` branch |
| `CRON_SECRET` | Bearer token the cron routes require. Without it every morning job is turned away, and Today says so |
| `EMAIL_TOKEN_SECRET` | **Required.** Signs unsubscribe, preferences, confirm and skip links. A long random string. Without it nothing is sent, and the send job says so. It used to fall back to the dashboard password; links signed that way still work, new ones are never made that way. Changing it breaks every link already in an inbox. |
| `RESEND_WEBHOOK_SECRET` | From Resend, Webhooks. Bounces and complaints are ignored without it |
| `DASHBOARD_PASSWORD` | Admin login. Also checks old email links, so keep the old value in mind when changing it |
| `NEXT_PUBLIC_BASE_URL` | `https://www.dailybriefhq.com`. With the `www`: the address without it redirects, which one-click unsubscribe may not do and which drops the `Authorization` header. The site corrects that one address itself |

## First run after deploying

1. Log in to the dashboard and open `/api/setup` once. It creates any missing tables, columns, and the unique index, and seeds default settings. Safe to repeat. The server runs the same migration when it starts (`instrumentation.ts`) and before each cron job. It only adds tables, columns and indexes. The build reads the archive before that migration has run, and falls back to the old columns, so the first deploy is not empty. If an old database holds two drafts for one day, the one-draft-a-day index is left out with a warning in the log. Your own draft is then the one used, or the newest, and a stop on either one stops the day. **Check for that before the first deploy**, with the query below.
   This only reads. Run it in the database console. No rows is the good answer. If there are any, look at both drafts, then take the day off the one you don't want with `UPDATE drafts SET issue_date = NULL WHERE id = ...`. Its text stays as a draft with no day.

   ```sql
   SELECT issue_date, language, count(*) AS drafts, array_agg(id ORDER BY updated_at) AS ids, bool_or(skipped_at IS NOT NULL) AS stopped
   FROM drafts
   WHERE issue_date >= to_char(now() AT TIME ZONE 'America/Toronto', 'YYYY-MM-DD')
   GROUP BY issue_date, language
   HAVING count(*) > 1
   ORDER BY issue_date;
   ```

   Then look for drafts with no day. The older version mails the newest one at 5 AM. This one never picks them up on its own, and only names one in the "Nothing queued" email. If one of these was meant for tomorrow, give it a day in **Write** once the new version is up:

   ```sql
   SELECT id, language, subject, updated_at FROM drafts
   WHERE issue_date IS NULL AND btrim(COALESCE(body_markdown, '')) <> ''
   ORDER BY updated_at DESC;
   ```

2. Set your email and the from address on **Settings**.
3. On **Schedule**, pick every day, weekdays, or weekly, choose the weekly edition day, and turn on automatic sending. Daily readers get every issue; weekly readers get the one sent on the weekly edition day. With "once a week" there is one issue, and every active reader gets it. On a weekdays schedule with a Saturday or Sunday weekly day, weekly readers get Friday's.
4. To see the preview before the first morning, press **Email me this** on the Preview page, or start the preview job from a terminal:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://www.dailybriefhq.com/api/cron/generate
```

It returns `{ ok, issueDate, subject, searched, previewSentTo }` and mails only you. With automatic sending on, that issue then goes out with the next send run. There is no such test for the send job: `/api/cron/send` **sends to everyone** when it is called between 7:00 AM and noon.

## Readers

| Status | Gets issues | How it happens |
|---|---|---|
| `pending` | no | Signed up while double opt-in is on, has not pressed Confirm |
| `active` | yes | |
| `unsubscribed` | no | Pressed Unsubscribe, on the page or in the mail app, or you did it for them in Readers |
| `archived` | no | "Archive all" in the dashboard |
| `bounced` | no | Resend reported a permanent bounce |
| `complained` | no | The reader pressed "spam" |

- The signup form gives the same answer for every address, so nobody can use it to look up who reads this. An active reader gets no email. Someone who left gets "Want back in?" and returns only by pressing the button.
- Opening a link never changes anything, because mail scanners open every link. The page behind it has a button.
- Double opt-in is the setting `double_opt_in`, off by default. The reply address is `reply_to`, the postal address is `mailing_address`. Emails invite replies only when `reply_to` is set.
- Consent is kept on each reader: `consent_at`, `consent_source` (`site`, `confirmed`, `import`, `dashboard`), `confirmed_at`. The CSV export has them.

- One address is one reader, however it was typed. Until July 2026 it was stored as typed, so an old list can hold `Ada@Example.com`, or that and `ada@example.com`. Those rows stay as they are. Every lookup ignores capitals (`lib/address.ts`), an address in two spellings gets one email, in the language and at the pace of the newer row, and none if either row left, was archived, bounced or complained. Unsubscribing or erasing one takes both. In Readers they are still two lines, and the total counts both.

**Importing a list.** Nothing is saved until you have seen how many will get mail, how many won't, and which columns weren't used. Any column named like unsubscribed, opted out, suppressed, cancelled, date left, left since, end date, stopped, removed, banned, 已退出 or "do not email" with a value in it, a date for example, means that person left, and they come in as `unsubscribed`. So does a "no" under newsletter, consent, active or "accepts email marketing", and words like "unsubscribed in March", "unsub" or 已退订 in any other column. In a status or consent column, a word this page doesn't know (Subscribed: Left) keeps the person off the list, and the check names the word. The same goes for a column under any other name (State, Type) as soon as one cell in it says bounced, unsubscribed, cancelled, inactive, removed, left, deleted, expired, lapsed or the like. A province in it (ON, Ontario) changes nothing. Any column that wasn't used and holds fewer than eight different values is listed with those values, so you can see whether one says who has left. A column under a name this page doesn't know (Last day) that holds mostly dates is asked about: is that when they left? Joined, start, birthday, created, updated and the like aren't. The usual words for Chinese (Traditional Chinese, 普通话, zh-TW) and for daily or weekly (每天, every week) are known. The check lists any other, and those people get the English edition or come in as weekly. It also says so when everybody in the file comes in as weekly. Notes, tags and groups are left out of that: there, such a word counts for that one person. An address Mailchimp "cleaned" comes in as `bounced`. Substack's `active_subscription` only says who pays, so it isn't used. Files from Excel on Windows are read in its Western or Chinese alphabet. Columns about texts, phone calls and orders are left alone. A file with a stray quotation mark is refused, because the cells it swallows may be the ones that say who left. When columns or two rows for one address disagree, the strictest one counts: spam complaint, bounced, unsubscribed, archived, not confirmed, active. Nobody already here is changed by an import, and anyone you erased is left out.

**Erasing a reader** removes their address everywhere, also from the record of who got which issue. A mark made from the address with `EMAIL_TOKEN_SECRET` stays there, which nobody can read back. It keeps the same text from reaching them twice if they sign up again. The same mark goes on a list of its own (`erased`), so an old export can't bring them back. Someone an earlier version erased is only known if they ever got an issue, and no mark is recognized after `EMAIL_TOKEN_SECRET` changes. They can still sign up themselves, and you can still add them by hand.

**Rolling back.** Turn automatic sending off first (Schedule, **Send on its own**), and turn it back on only when you have looked at what is queued. An older version picks up a draft with no date at 5 AM and mails it, even one you already sent by hand. It also ignores **If you don't write one** being off, so an AI draft would go out.

Then, before the older version runs, remove the index that keeps a day to one draft:

```sql
DROP INDEX IF EXISTS drafts_day_uq;
```

The older version adds a second row for a day in a few cases (a day you stopped before anything was written, for example). With the index there, that fails and the morning's job stops with an error. No draft is lost by dropping it. A day like that has no stop the older version is sure to see, so stop it again there once it has a draft. After going forward again, put it back:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS drafts_day_uq ON drafts (issue_date, language) WHERE issue_date >= '2026-12-22';
```

If that says there are duplicates, find them with the first query under "First run after deploying".

Emails sent by this version link to `/unsubscribe` and `/confirm`, pages an older version does not have. Before rolling back past it, add a redirect from `/unsubscribe` to `/api/unsubscribe` with the query kept, or the Unsubscribe link in mail already delivered stops working. Canadian law keeps that link alive for 60 days. The older version signs links the same way and has nothing behind `/confirm`, so people halfway through confirming have to sign up again. The mail app's own unsubscribe button posts to `/api/unsubscribe` and works in both. Going forward is safe: old emails link to `GET /api/unsubscribe`, which still opens the page. The added columns can stay. The Chinese of issues the older version sent is copied over at the next start, and Today goes by the newer of the settings and the run log, so it doesn't say that no job ran.

An older version also looks addresses up exactly as they are stored. **Readers stored with capital letters can't unsubscribe there**: not from the page, not from the mail app's button, and a complaint from one is not recorded. An address in two spellings is mailed twice, even when one of them left. So before rolling back past this version, look for them. This only reads:

```sql
SELECT id, email, status FROM subscribers WHERE email <> lower(btrim(email)) ORDER BY lower(btrim(email));
```

If there are any, leave automatic sending off for as long as the older version runs, or take those readers off by hand. Going forward again needs nothing. The dashboard asks for the password once after going either way.

**Bounces and complaints.** In Resend, Webhooks, add `https://www.dailybriefhq.com/api/webhooks/resend` with the events `email.bounced`, `email.complained`, `email.suppressed`, `email.delivered` and `email.failed`. Put its signing secret in Vercel as `RESEND_WEBHOOK_SECRET`.

## Testing the emails

```bash
npm run test:email                       # signup, links, sending, webhook, content
RENDER_TO=/tmp/mail npx vitest run tests/email/render.test.ts   # every email as a file (needs source.en.json and source.zh.json there)
npm run local                            # the whole site, with a mailbox that sends nothing
```

The tests call the real routes with a real Postgres in memory and a pretend Resend. They cannot reach the network.

## Local development

```bash
cp .env.local.example .env.local   # fill in values
npm install
npm run dev
npm test
```

## Pages

| Page | URL | What it does |
|---|---|---|
| Front page | `/`, `/zh` | The sunrise. Scrolling moves the clock from 2:41 AM to sunrise. Readers with reduced motion, no JavaScript or no graphics card get a still picture. `?sky=on` forces the live version for testing. |
| Issue | `/issues/[slug]`, `/zh/issues/[slug]` | Listen reads it aloud with the reader's own device voice. Nothing is sent anywhere. |
| Archive | `/issues`, `/zh/issues` | A wall of small front pages, or `?view=list`. Each sheet shows the real sky over Toronto at 7:00 that morning (`lib/sun.ts`, `lib/moon.ts`). Mornings with no issue stay visible as gaps. |
| Missing | any other address | `middleware.ts` answers with `/lost` or `/zh/lost` and a 404. A new public page needs a line in `lib/public-paths.ts`; a test fails without it. |
| Words | `/words` | Every term an issue explained |
| Search | `/search.json` | The index behind the search box on every page (`/` or Ctrl K) |
| Subscribe | `/subscribe` | |
| Today | `/dashboard` | Where this morning stands, with one main button |
| Preview | `/preview` | |
| Write | `/compose/en`, `/compose/zh` | |
| Readers | `/subscribers` | |
| Schedule | `/schedule` | Send days, weekly day, and what happens when you don't write |
| Sent | `/history` | |
| Settings | `/settings` | |

**Sign out everywhere** ends the session on every device, not only the one you press it on. The cookie carries a number that is kept in `settings` as `session_version`, and signing out raises it.

Anything that sends, stops or removes is a button you hold down, so a stray tap does nothing.
