import { NextResponse } from 'next/server'
import { writer } from '@/lib/byline'
import { errorMessage, loadSettings, mailOwner, senderFrom } from '@/lib/cron'
import { issueComposer, tooLong } from '@/lib/send-issue'
import { oneLine } from '@/lib/settings'
import { adminOnly } from '@/lib/admin-only'

/** The real email, to the owner only, with links that really work for the owner's address. */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    const subject = oneLine(body?.subject, 250)
    const bodyMarkdown = typeof body?.bodyMarkdown === 'string' ? body.bodyMarkdown : ''
    if (!subject || !bodyMarkdown.trim()) return NextResponse.json({ error: 'Subject and body are required' }, { status: 400 })
    const s = await loadSettings()
    const { ownerEmail } = senderFrom(s)
    if (!ownerEmail) return NextResponse.json({ error: 'Owner email not configured in Settings' }, { status: 400 })

    const zh = body.language === 'zh', previewText = oneLine(body.previewText, 200) || null
    const mail = issueComposer(s, {
      subject, previewText, bodyMarkdown, slug: null, issueDate: null, writtenBy: writer(zh && body.englishBy !== undefined ? body.englishBy : body.writtenBy), writtenByZh: writer(body.writtenBy), sentAt: new Date(),
      subjectZh: zh ? subject : null, previewTextZh: zh ? previewText : null, bodyMarkdownZh: zh ? bodyMarkdown : null,
    })({ email: ownerEmail, language: zh ? 'zh' : 'en' })
    await mailOwner(s, { ...mail, subject: `[TEST] ${subject}` })
    const kb = tooLong(mail.html)
    return NextResponse.json({ success: true, sentTo: ownerEmail, ...(kb ? { warning: `This issue is ${kb} KB. Gmail cuts emails off at about 100 KB.` } : {}) })
  } catch (err) {
    console.error('[send-test] failed:', errorMessage(err))
    return NextResponse.json({ error: `Test send failed. ${errorMessage(err)}` }, { status: 502 })
  }
}
