// The three emails a reader gets that are not an issue: confirm your address,
// come back, and welcome. Copy lives here, design lives in email-template.ts.
import { buildEmailHtml, buildEmailText, escapeHtml, type EmailLanguage } from '@/lib/email-template'
import { grantLink, readerLinks } from '@/lib/links'
import { mailSender, senderFrom } from '@/lib/cron'
import { sendEmail, type OutgoingEmail } from '@/lib/email'
import { weeklyReadersDay } from '@/lib/schedule'

type Settings = Record<string, string>
export interface MailReader { email: string; language: EmailLanguage; frequency: 'daily' | 'weekly' | 'both' }

const DAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
}

/** A solid button that is still a button in Outlook: the colour is on the cell. */
function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 26px;"><tr><td bgcolor="#F0431E" style="background:#F0431E;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:15px 26px;font-family:'Libre Franklin','Helvetica Neue',Helvetica,'PingFang SC','Microsoft YaHei',Arial,sans-serif;font-size:17px;line-height:1.2;font-weight:bold;color:#15181E;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`
}

interface Copy { subject: string; preview: string; headline: string; html: string; text: string; reason?: string }

function assemble(s: Settings, reader: MailReader, copy: Copy, opts: { replies?: boolean } = {}): OutgoingEmail {
  const { newsletterName, baseUrl, mailingAddress, replyTo } = senderFrom(s)
  const links = readerLinks(reader.email, baseUrl)
  const shared = {
    newsletterName, siteUrl: baseUrl, language: reader.language, subject: copy.headline, mailingAddress, reason: copy.reason,
    unsubscribeUrl: links.unsubscribe,
    preferencesUrl: opts.replies === undefined ? undefined : links.preferences,
    replies: !!opts.replies && !!replyTo,
  }
  return {
    to: reader.email, subject: copy.subject, unsubscribeUrl: links.oneClick,
    html: buildEmailHtml({ ...shared, bodyHtml: copy.html, previewText: copy.preview }),
    text: buildEmailText({ ...shared, bodyText: copy.text }),
  }
}

/** First issues worth reading: real ones, already on the site. */
const PICK = {
  en: {
    path: '/issues/entry-level-jobs-when-ai-does-the-junior-work',
    title: 'The entry-level job market when AI does the junior work',
    line: 'Youth unemployment in Canada averaged 13.8% last year, and there was no recession. How much of that is AI?',
  },
  zh: {
    path: '/zh/issues/canada-and-the-us-both-hiked-only-one-wants-more',
    title: '加拿大和美国同日加息，只有一方还想再加',
    line: '两家央行同一天加息，接下来的打算却不一样。',
  },
}

export function welcomeEmail(s: Settings, reader: MailReader): OutgoingEmail {
  const { newsletterName: name, baseUrl, replyTo } = senderFrom(s)
  const zh = reader.language === 'zh'
  const links = readerLinks(reader.email, baseUrl)
  const weekly = reader.frequency === 'weekly'
  const day = DAYS[reader.language][weeklyReadersDay(s)]
  const pick = PICK[reader.language]
  const safe = escapeHtml(name)
  const a = (href: string, label: string) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;"><tr><td class="rule-ink" style="border-top:3px solid #15181E;border-bottom:1px solid #15181E;padding:16px 0 18px;"><a class="t-ink" href="${escapeHtml(baseUrl + pick.path)}" style="font-family:Georgia,${zh ? "'Songti SC','Noto Serif CJK SC',SimSun," : ''}'Times New Roman',serif;font-size:${zh ? 22 : 25}px;line-height:${zh ? 1.45 : 1.2};font-weight:bold;color:#15181E;text-decoration:underline;">${escapeHtml(pick.title)}</a><br><span class="t-muted" style="display:inline-block;padding-top:8px;font-size:17px;line-height:${zh ? 1.8 : 1.5};color:#555B64;">${escapeHtml(pick.line)}</span></td></tr></table>`

  if (zh) {
    const when = weekly ? `你会每周收到一期，${day}早上 7 点左右（多伦多时间）。` : '有新一期的那天，早上 7 点左右（多伦多时间）送到。'
    const what = `${name} 是 Joseph Leung 的经济与 AI 晨报：每期讲清楚一两条消息，难懂的词当场解释。`
    const ask = '有个问题想问你：钱或者 AI 方面，有什么事你一直想弄明白？直接回复就行，Joseph 会收到。'
    const set = `你现在的设置：${weekly ? '每周一期' : '每天'}，中文版。`
    return assemble(s, reader, {
      subject: `欢迎订阅 ${name}`, preview: '订阅成功。先从这一期读起。', headline: '欢迎，你已经在名单上了。',
      html: `<p>${escapeHtml(what)}</p><p>${when}</p><p>等第一期的时候，可以先读这篇：</p>${card}${replyTo ? `<p>${ask}</p>` : ''}<p>${set}${a(links.preferences, '改设置')}。</p>`,
      text: [what, when, `等第一期的时候，可以先读这篇：\n${pick.title}\n${baseUrl}${pick.path}`, replyTo ? ask : '', `${set}改设置：${links.preferences}`].filter(Boolean).join('\n\n'),
    }, { replies: true })
  }
  const when = weekly ? `You get one issue a week, on ${day}, at about 7:00 AM Toronto time.` : 'Issues land at about 7:00 AM Toronto time.'
  const what = `is Joseph Leung’s morning brief on economics and AI: a story or two, with the hard words explained where they come up.`
  const ask = 'One question for you: what about money or AI have you been meaning to understand? Hit reply. It goes to Joseph.'
  const set = `You get ${weekly ? 'the weekly issue' : 'every issue'}, in English.`
  return assemble(s, reader, {
    subject: `Welcome to ${name}`, preview: 'You are on the list. Start with this one.', headline: 'You’re on the list.',
    html: `<p>${safe} ${what}</p><p>${when}</p><p>While you wait for the first one, read this:</p>${card}${replyTo ? `<p>${ask}</p>` : ''}<p>${set} ${a(links.preferences, 'Change that')}.</p>`,
    text: [`${name} ${what}`, when, `While you wait for the first one, read this:\n${pick.title}\n${baseUrl}${pick.path}`, replyTo ? ask : '', `${set} Change that: ${links.preferences}`].filter(Boolean).join('\n\n'),
  }, { replies: true })
}

/** Sent only when double opt-in is on. */
export function confirmEmail(s: Settings, reader: MailReader): OutgoingEmail {
  const { newsletterName: name, baseUrl } = senderFrom(s)
  const url = grantLink(baseUrl, { ...reader, purpose: 'confirm' })
  if (reader.language === 'zh') {
    const line = `有人用这个邮箱订阅了 ${name}。如果是你，请点一下按钮。确认之前，我们不会给你发任何一期。`
    const no = '不是你？不用理会这封邮件，什么都不会发生。链接 7 天后失效。'
    return assemble(s, reader, {
      subject: `请确认订阅 ${name}`, preview: '点一下就好。', headline: '请确认你的邮箱',
      html: `<p>${escapeHtml(line)}</p>${button(url, '确认订阅')}<p>${no}</p>`,
      text: `${line}\n\n确认订阅：${url}\n\n${no}`, reason: `有人在 ${baseUrl.replace(/^https?:\/\//, '')} 填写了这个地址。`,
    })
  }
  const line = `Someone signed this address up for ${name}. If it was you, press the button. No issues are sent until you do.`
  const no = 'Not you? Ignore this email and nothing happens. The link stops working in 7 days.'
  return assemble(s, reader, {
    subject: `Confirm your ${name} subscription`, preview: 'One press and you are on the list.', headline: 'Confirm your address',
    html: `<p>${escapeHtml(line)}</p>${button(url, 'Confirm')}<p>${no}</p>`,
    text: `${line}\n\nConfirm: ${url}\n\n${no}`, reason: `This address was entered at ${baseUrl.replace(/^https?:\/\//, '')}.`,
  })
}

/** Someone who left has been signed up again. Only they can say yes. */
export function returnEmail(s: Settings, reader: MailReader): OutgoingEmail {
  const { newsletterName: name, baseUrl } = senderFrom(s)
  const url = grantLink(baseUrl, { ...reader, purpose: 'return' })
  if (reader.language === 'zh') {
    const line = `你以前退订了 ${name}，刚才有人又用这个邮箱订阅。如果是你想回来，请点一下按钮。`
    const no = '不是你？不用理会，你仍然是退订状态。链接 7 天后失效。'
    return assemble(s, reader, {
      subject: `想重新订阅 ${name} 吗？`, preview: '你目前仍是退订状态。', headline: '想回来吗？',
      html: `<p>${escapeHtml(line)}</p>${button(url, '重新订阅')}<p>${no}</p>`,
      text: `${line}\n\n重新订阅：${url}\n\n${no}`, reason: `有人在 ${baseUrl.replace(/^https?:\/\//, '')} 填写了这个地址。`,
    })
  }
  const line = `You left ${name}, and this address was just signed up again. If you want back in, press the button.`
  const no = 'Not you? Ignore this email and you stay off the list. The link stops working in 7 days.'
  return assemble(s, reader, {
    subject: `Come back to ${name}?`, preview: 'You are still off the list.', headline: 'Want back in?',
    html: `<p>${escapeHtml(line)}</p>${button(url, 'Put me back on the list')}<p>${no}</p>`,
    text: `${line}\n\nPut me back on the list: ${url}\n\n${no}`, reason: `This address was entered at ${baseUrl.replace(/^https?:\/\//, '')}.`,
  })
}

export async function deliverMail(s: Settings, mail: OutgoingEmail, key?: string) {
  return sendEmail(mail, mailSender(s), key)
}
