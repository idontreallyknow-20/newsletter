// Pure HTML template, no server deps, safe to import from client components.
//
// The email is the morning edition of the site, printed in two inks: night
// blue and the orange of the sun. The dot in "Daily.Brief" is that sun.
// Tables and inline styles carry the whole design, because some versions of
// Gmail and Outlook throw the <style> block away. The block only adds the phone
// sizes and the night colours.
import { SITE_URL } from '@/lib/seo'

/** Escape a string for safe interpolation into HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export type EmailLanguage = 'en' | 'zh'

export interface EmailTemplateOptions {
  newsletterName: string
  bodyHtml: string
  unsubscribeUrl: string
  preferencesUrl?: string
  previewText?: string
  /** Shown as the headline inside the email. Falls back to no headline. */
  subject?: string
  /** YYYY-MM-DD in Toronto. Rendered as the dateline. */
  issueDate?: string
  language?: EmailLanguage
  /** Public link to this issue on the site, for the "Read on the web" line. */
  readOnlineUrl?: string
  siteUrl?: string
  authorName?: string
  /** From Settings. Printed in the footer when there is one. */
  mailingAddress?: string
  /** True when replies reach an inbox someone reads (the reply_to setting). */
  replies?: boolean
  /** Who wrote this issue. AI unless told otherwise. */
  writtenBy?: string | null
  /** Who made the Chinese edition: 'owner', 'ai', or 'none' when a Chinese reader gets the English text. */
  writtenByZh?: string | null
  /** Why this person got this email. Defaults to "you subscribed". */
  reason?: string
  /** Plain line above the headline, such as "This issue has no Chinese edition". */
  notice?: string
  /** Trusted HTML shown above the headline (the owner's preview banner). */
  banner?: string
}

const NIGHT = '#0E1526'
const GROUND = '#E6E8E4'
const SHEET = '#F4F5F2'
const INK = '#15181E'
const MUTED = '#555B64'
const RULE = '#C3C7C3'
const SUN = '#F0431E'
const SUN_TEXT = '#BF310E'

const FONTS = {
  en: {
    serif: "Georgia, 'Times New Roman', serif",
    sans: "'Libre Franklin', 'Helvetica Neue', Helvetica, Arial, sans-serif",
  },
  zh: {
    serif: "'Songti SC', 'Noto Serif CJK SC', 'Source Han Serif SC', 'Noto Serif SC', STSong, SimSun, Georgia, serif",
    sans: "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Noto Sans SC', 'Helvetica Neue', Arial, sans-serif",
  },
}

export const EMAIL_STRINGS = {
  en: {
    strap: 'Economics and AI, in plain words',
    lands: 'Goes out after 7:00 AM Toronto time',
    who: (name: string, author: string) => `${name} is ${author}’s morning brief on economics and AI.`,
    how: (first: string) => `Drafted overnight with AI. ${first} gets it by email before it goes out and can stop it.`,
    wrote: (author: string) => `${author} wrote this issue.`,
    translated: '',
    chinese: () => '',
    reply: (first: string) => `Reply to this email and it reaches ${first}.`,
    reason: (name: string) => `You are getting this because you subscribed to ${name}.`,
    readOnline: 'Read this on the web',
    preferences: 'Preferences',
    unsubscribe: 'Unsubscribe',
  },
  zh: {
    strap: '用大白话讲经济和AI',
    lands: '多伦多时间早上7点后发出',
    who: (name: string, author: string) => `${name}是${author}的经济与AI晨报。`,
    how: (first: string) => `稿子由AI连夜起草。发出之前，${first}会先收到，也可以叫停。`,
    wrote: (author: string) => `这一期由${author}撰写。`,
    translated: '中文版由AI翻译。',
    chinese: (author: string) => `英文稿由AI连夜起草，中文版由${author}撰写。`,
    reply: (first: string) => `直接回复这封邮件，${first}就能收到。`,
    reason: (name: string) => `你收到这封邮件，是因为你订阅了${name}。`,
    readOnline: '在网页上阅读',
    preferences: '订阅设置',
    unsubscribe: '退订',
  },
}

/** The line in the footer that says who made this edition. It names both writers when they differ. */
function madeBy(t: (typeof EMAIL_STRINGS)[EmailLanguage], author: string, by: Pick<EmailTemplateOptions, 'writtenBy' | 'writtenByZh'>): string {
  const own = by.writtenByZh === 'owner'
  if (by.writtenBy === 'owner') return t.wrote(author) + (own || by.writtenByZh === 'none' ? '' : t.translated)
  return (own && t.chinese(author)) || t.how(author.split(/\s+/)[0])
}

/** "Saturday, September 5, 2026" from "2026-09-05", without touching the host timezone. */
export function formatIssueDate(issueDate: string, language: EmailLanguage = 'en'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(issueDate)
  if (!m) return issueDate
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
  return d.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/**
 * Put the design on the tags markdown produces, inline. The input is our own
 * renderer's output, which has bare tags and nothing else, so matching the
 * bare tag is safe. Tags that already carry a style are left alone.
 */
function styleBody(html: string, language: EmailLanguage): string {
  const zh = language === 'zh', { serif, sans } = FONTS[language]
  const size = zh ? 'font-size:17px;line-height:1.85' : 'font-size:18px;line-height:1.62'
  const text = `font-family:${serif};${size};color:${INK}`
  const heading = `font-family:${serif};font-weight:bold;color:${INK};${zh ? '' : 'letter-spacing:-0.01em;'}`
  const styles: Record<string, string> = {
    p: `margin:0 0 20px;${text};`,
    h1: `margin:36px 0 12px;font-size:27px;line-height:1.2;${heading}`,
    h2: `margin:36px 0 12px;padding:18px 0 0;border-top:1px solid ${RULE};font-size:${zh ? 22 : 25}px;line-height:${zh ? 1.45 : 1.2};${heading}`,
    h3: `margin:28px 0 8px;font-size:20px;line-height:1.3;${heading}`,
    ul: `margin:0 0 20px;padding:0 0 0 24px;${text};`,
    ol: `margin:0 0 20px;padding:0 0 0 24px;${text};`,
    li: `margin:0 0 8px;`,
    strong: `font-weight:bold;color:${INK};border-bottom:2px solid ${SUN};`,
    em: zh ? 'font-style:normal;font-weight:bold;' : 'font-style:italic;',
    blockquote: `margin:0 0 20px;padding:0 0 0 18px;border-left:3px solid ${SUN};`,
    hr: `border:0;border-top:1px solid ${RULE};margin:32px 0;`,
    table: `border-collapse:collapse;width:100%;margin:0 0 22px;font-family:${sans};font-size:15px;line-height:1.45;color:${INK};`,
    th: `border-bottom:2px solid ${INK};padding:8px 10px 8px 0;text-align:left;vertical-align:bottom;font-weight:bold;`,
    td: `border-bottom:1px solid ${RULE};padding:8px 10px 8px 0;text-align:left;vertical-align:top;`,
    pre: `margin:0 0 20px;padding:12px 14px;background:${GROUND};white-space:pre-wrap;word-break:break-word;font-size:15px;`,
    code: `font-family:Menlo,Consolas,monospace;font-size:0.88em;`,
  }
  let first = true
  return html
    .replace(/<(p|h1|h2|h3|ul|ol|li|strong|em|blockquote|hr|table|th|td|pre|code)(?: align="(\w+)")?>/g, (_m, tag: string, align?: string) => {
      let style = styles[tag]
      // The first paragraph is the lead, set a step larger.
      if (tag === 'p' && first) style = style.replace(/font-size:\d+px;line-height:[\d.]+/, zh ? 'font-size:19px;line-height:1.8' : 'font-size:21px;line-height:1.5')
      if (tag === 'h2' && first) style = style.replace('margin:36px', 'margin:0').replace(/padding:18px 0 0;border-top:[^;]+;/, '')
      if (tag !== 'strong' && tag !== 'em') first = false
      if (align) style = style.replace('text-align:left', `text-align:${align}`)
      // Lets a right-to-left paragraph start from the right.
      const dir = tag === 'p' || tag === 'h2' || tag === 'li' ? ' dir="auto"' : ''
      return `<${tag} class="t-${tag}"${dir} style="${style}">`
    })
    // Only bare links. A button brings its own style, and a second style attribute would be ignored or worse.
    .replace(/<a (href="[^"]*"(?: title="[^"]*")?)>/g, `<a class="t-a" style="color:${SUN_TEXT};text-decoration:underline;" $1>`)
    .replace(/<img src=/g, `<img class="t-img" style="display:block;max-width:100%;height:auto;margin:0 0 20px;font-family:${sans};font-size:14px;color:${MUTED};" src=`)
}

/** The sun. Outlook on Windows cannot draw a circle, so it gets a coloured full stop. */
function sun(px: number): string {
  return `<span style="color:${SUN};"><!--[if mso]>.<![endif]--><!--[if !mso]><!--><span style="display:inline-block;width:${px}px;height:${px}px;border-radius:50%;overflow:hidden;vertical-align:baseline;background:${SUN};margin:0 ${Math.round(px / 4)}px;font-size:0;line-height:0;">&nbsp;</span><!--<![endif]--></span>`
}

export function buildEmailHtml(opts: EmailTemplateOptions): string {
  const { previewText, issueDate, banner } = opts
  const language: EmailLanguage = opts.language === 'zh' ? 'zh' : 'en'
  const zh = language === 'zh'
  const t = EMAIL_STRINGS[language]
  const { serif, sans } = FONTS[language]
  const rawName = opts.newsletterName.trim() || 'Daily Brief'
  const author = opts.authorName || 'Joseph Leung'
  const firstName = author.split(/\s+/)[0]
  const name = escapeHtml(rawName)
  const siteUrl = escapeHtml(opts.siteUrl || SITE_URL)
  const siteLabel = siteUrl.replace(/^https?:\/\//, '')
  const subject = opts.subject ? escapeHtml(opts.subject) : ''
  const dateline = issueDate ? escapeHtml(formatIssueDate(issueDate, language)) : escapeHtml(t.strap)
  const title = subject ? `${subject} · ${name}` : name

  const words = rawName.split(/\s+/)
  const wordmark = words.length === 2
    ? `${escapeHtml(words[0])}${sun(11)}${escapeHtml(words[1])}`
    : `${name}${sun(11)}`

  // Hidden preheader: shown next to the subject line in most inboxes. The
  // padding stops the app from filling the rest of the line with the dateline.
  const preheader = previewText
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(previewText)}${'&#8199;&#847;'.repeat(60)}</div>`
    : ''

  const small = `font-family:${sans};font-size:14px;line-height:${zh ? 1.8 : 1.6};color:${MUTED};`
  const footLink = (href: string, label: string) =>
    `<a class="t-foot" href="${escapeHtml(href)}" style="display:inline-block;padding:8px 18px 8px 0;font-family:${sans};font-size:15px;line-height:1.4;color:${INK};text-decoration:underline;">${escapeHtml(label)}</a>`

  return `<!DOCTYPE html>
<html lang="${zh ? 'zh-CN' : 'en-CA'}" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${title}</title>
  <!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
  <style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table { border-spacing: 0; }
    .t-body { overflow-wrap: anywhere; word-break: ${zh ? 'normal' : 'break-word'}; }
    @media only screen and (max-width: 620px) {
      .outer { padding: 0 !important; }
      .pad { padding-left: 20px !important; padding-right: 20px !important; }
      .headline { font-size: ${zh ? 28 : 32}px !important; }
      .wordmark { font-size: 32px !important; }
    }
    @media only screen and (max-width: 500px) {
      .band-l, .band-r { display: block !important; width: auto !important; text-align: left !important; }
      .band-r { padding-top: 0 !important; }
      .t-table { font-size: 13px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .outer, .page { background: #070B14 !important; }
      .sheet { background: ${NIGHT} !important; }
      .band { background: #1B2742 !important; }
      .headline, .wordmark, .t-body, .t-p, .t-h1, .t-h2, .t-h3, .t-ul, .t-ol, .t-li, .t-strong, .t-table, .t-th, .t-foot, .t-ink { color: #F4F5F2 !important; }
      .t-muted, .t-muted p, .t-img { color: #B4BAC4 !important; }
      .t-a { color: #FF8A66 !important; }
      .t-h2, .t-td, .t-hr, .rule { border-color: #3A4662 !important; }
      .t-th, .rule-ink { border-color: #F4F5F2 !important; }
      .t-pre { background: #1B2742 !important; }
    }
  </style>
</head>
<body class="page" style="margin:0;padding:0;background:${GROUND};">
  ${preheader}
  <table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${GROUND}" style="background:${GROUND};">
    <tr>
      <td align="center" class="outer" style="padding:28px 12px 40px;">
        <!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" class="sheet" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${SHEET}" style="max-width:640px;background:${SHEET};">

          <!-- Night band -->
          <tr>
            <td class="band pad" bgcolor="${NIGHT}" style="background:${NIGHT};padding:0 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="band-l" align="left" style="padding:11px 0;font-family:${sans};font-size:13px;line-height:1.4;color:#F4F5F2;">${dateline}</td>
                  <td class="band-r" align="right" style="padding:11px 0;font-family:${sans};font-size:13px;line-height:1.4;color:#FFCF70;">${escapeHtml(t.lands)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Nameplate -->
          <tr>
            <td class="pad" style="padding:24px 40px 0;">
              <a href="${siteUrl}" style="text-decoration:none;color:${INK};"><span class="wordmark" style="font-family:Georgia,'Times New Roman',serif;font-size:38px;font-weight:bold;letter-spacing:-0.04em;line-height:1.1;color:${INK};">${wordmark}</span></a>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">
                <tr><td class="rule-ink" style="border-top:3px solid ${INK};font-size:0;line-height:0;height:3px;">&nbsp;</td></tr>
                <tr><td class="rule-ink" style="border-top:1px solid ${INK};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr>
              </table>
            </td>
          </tr>
${banner ? `
          <tr><td class="pad" style="padding:22px 40px 0;">${banner}</td></tr>` : ''}${opts.notice ? `
          <tr><td class="pad t-muted" style="padding:22px 40px 0;${small}">${escapeHtml(opts.notice)}</td></tr>` : ''}${subject ? `
          <!-- Headline -->
          <tr>
            <td class="pad" style="padding:28px 40px 0;">
              <h1 class="headline" style="margin:0;font-family:${serif};font-size:${zh ? 32 : 40}px;line-height:${zh ? 1.35 : 1.08};font-weight:bold;letter-spacing:${zh ? '0' : '-0.025em'};color:${INK};overflow-wrap:anywhere;">${subject}</h1>
            </td>
          </tr>` : ''}

          <!-- Body -->
          <tr>
            <td class="pad t-body" style="padding:24px 40px 16px;font-family:${serif};font-size:18px;line-height:1.62;color:${INK};word-break:${zh ? 'normal' : 'break-word'};">
              ${styleBody(opts.bodyHtml, language)}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="pad" style="padding:0 40px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="rule-ink t-muted" style="border-top:3px solid ${INK};padding:18px 0 0;${small}">
                    <p style="margin:0 0 10px;">${escapeHtml(t.who(rawName, author))}${zh ? '' : ' '}${escapeHtml(madeBy(t, author, opts))}</p>${opts.replies ? `
                    <p style="margin:0 0 10px;">${escapeHtml(t.reply(firstName))}</p>` : ''}
                    <p style="margin:0 0 6px;">${escapeHtml(opts.reason ?? t.reason(rawName))}</p>
                    <div>${opts.readOnlineUrl ? footLink(opts.readOnlineUrl, t.readOnline) : ''}${opts.preferencesUrl ? footLink(opts.preferencesUrl, t.preferences) : ''}${footLink(opts.unsubscribeUrl, t.unsubscribe)}</div>
                    <p style="margin:10px 0 0;">${name}, <a class="t-muted" href="${siteUrl}" style="color:${MUTED};text-decoration:underline;">${siteLabel}</a>${opts.mailingAddress ? `<br>${escapeHtml(opts.mailingAddress)}` : ''}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`
}

/** The same email as plain text. `bodyText` comes from lib/email-text.ts. */
export function buildEmailText(opts: Omit<EmailTemplateOptions, 'bodyHtml' | 'banner'> & { bodyText: string }): string {
  const language: EmailLanguage = opts.language === 'zh' ? 'zh' : 'en'
  const t = EMAIL_STRINGS[language]
  const name = opts.newsletterName.trim() || 'Daily Brief'
  const author = opts.authorName || 'Joseph Leung', firstName = author.split(/\s+/)[0]
  const colon = language === 'zh' ? '：' : ': '
  return [
    [name, opts.issueDate ? formatIssueDate(opts.issueDate, language) : ''].filter(Boolean).join(' · '),
    opts.notice,
    opts.subject,
    opts.bodyText,
    '* * *',
    `${t.who(name, author)}${language === 'zh' ? '' : ' '}${madeBy(t, author, opts)}`,
    opts.replies ? t.reply(firstName) : '',
    opts.reason ?? t.reason(name),
    [
      opts.readOnlineUrl ? `${t.readOnline}${colon}${opts.readOnlineUrl}` : '',
      opts.preferencesUrl ? `${t.preferences}${colon}${opts.preferencesUrl}` : '',
      `${t.unsubscribe}${colon}${opts.unsubscribeUrl}`,
    ].filter(Boolean).join('\n'),
    [`${name}, ${opts.siteUrl || SITE_URL}`, opts.mailingAddress].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n') + '\n'
}

/** Gmail cuts an email off at about 102 KB, which would hide the unsubscribe link. */
export const MAX_EMAIL_BYTES = 100_000
export const emailBytes = (html: string) => new TextEncoder().encode(html).length
