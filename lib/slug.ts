import { eq, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '')
}

/** A slug no other issue has. Takes the date when the subject is taken, or has no letters a URL can use. */
export async function uniqueSlug(subject: string, issueDate: string): Promise<string> {
  const base = slugify(subject)
  const candidates = [...(base ? [base, `${base}-${issueDate}`] : [`issue-${issueDate}`]), ...[2, 3, 4, 5].map(n => `${base || 'issue'}-${issueDate}-${n}`)]
  const taken = new Set((await db.select({ slug: sentEmails.slug }).from(sentEmails).where(or(...candidates.map(c => eq(sentEmails.slug, c))))).map(r => r.slug))
  return candidates.find(c => !taken.has(c)) ?? `${base || 'issue'}-${issueDate}-${Date.now()}`
}
