# Daily Brief

A free morning newsletter on economics and AI, sent at 7:00 AM Toronto time in English and Simplified Chinese. This repo is the whole thing: the public site at [dailybriefhq.com](https://www.dailybriefhq.com), the subscriber list, the desk where issues are written and checked, and the cron jobs that send each issue.

![The front page at sunrise](docs/screens/front.jpg)

![The drawings that run through the issues](docs/screens/drawings.jpg)

## Stack

Next.js 15 (App Router) and React 19, Neon Postgres with Drizzle, Resend for email, plain CSS, WebGL and the View Transitions API for motion (no animation library), hosted on Vercel with two daily cron jobs.

## Run it locally

```bash
cp .env.local.example .env.local   # fill in the values
npm install
npm run dev                        # http://localhost:3000
npm test
```

No accounts to hand? `npm run local` starts the whole site on a throwaway Postgres in memory, with sample issues, made-up readers and a mailbox that sends nothing. The dashboard password is `local`.

Open `/api/setup` once after logging in to create the tables. Environment variables, the daily schedule, the Claude Routine hand-off and the dashboard pages are documented in [docs/operations.md](docs/operations.md).

To use a portrait on the site, put a JPEG at `public/joseph.jpg`; without it a monogram is shown.

## Built by

Built by [Joseph Leung](https://joseph-leung.vercel.app), a Grade 11 student in Richmond Hill, Ontario.
