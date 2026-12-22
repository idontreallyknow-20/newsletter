# Email rules, and where each one is met

A checklist, not legal advice. Tests are in `tests/email/`; run them with `npm run test:email`.

Daily Brief is free and sells nothing. The rules below are written for commercial mail, but the CRTC says [newsletters can count](https://crtc.gc.ca/eng/com500/faq500.htm), so this follows them all.

## Canada: CASL

Sources: [Electronic Commerce Protection Regulations (CRTC), SOR/2012-36](https://laws-lois.justice.gc.ca/eng/regulations/SOR-2012-36/page-1.html), [CRTC questions and answers](https://crtc.gc.ca/eng/com500/faq500.htm), [CRTC guide to consent](https://crtc.gc.ca/eng/com500/guide.htm).

| Rule | Where | Test |
|---|---|---|
| Say who is sending | Footer of every email, `lib/email-template.ts` | `leads` L1, `content` "words that must not appear" |
| Give a mailing address, plus a phone, email or web address | Website always. **Mailing address only once the `mailing_address` setting is filled in.** A PO box is allowed | `leads` L1 |
| Unsubscribing is clear and easy | Footer link, page with one button, one-click in the mail app | `links` "one-click", "the unsubscribe page" |
| It works for 60 days and takes effect within 10 business days | Links do not expire, and take effect at once. Old links still work | `links` "what can happen to a link", `sending` "leaves between two batches" |
| Consent is asked for, not assumed | Nothing is on the list until someone types the address. With `double_opt_in` they also confirm | `leads` L7, `signup` "double opt-in" |
| You can prove consent | `consent_at`, `consent_source`, `confirmed_at` on each reader. Empty for readers from before December 2026 | `signup` "extra fields", `admin` "import" |
| The signup form names the sender and says you can leave | The form on the site, not this code | none |

## United States: CAN-SPAM

Source: [FTC compliance guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).

| Rule | Where | Test |
|---|---|---|
| True From and subject lines | Settings; line breaks are removed so nobody can add headers | `content` "a line break in the subject" |
| A valid postal address (street, PO box or registered private mailbox) | The `mailing_address` setting. **Not met until it is filled in** | `leads` L1 |
| Opting out works for 30 days, within 10 business days, with no login or fee | Same as above | `links` |

## Gmail and Yahoo

Sources: [Gmail sender guidelines](https://support.google.com/mail/answer/81126?hl=en), [Yahoo sender best practices](https://senders.yahooinc.com/best-practices/).

| Rule | Where | Test |
|---|---|---|
| SPF or DKIM for everyone; SPF, DKIM and DMARC at 5,000 a day | DNS. DKIM and SPF are in place for Resend. **There is no DMARC record** | checked by hand, December 22, 2026 |
| One-click unsubscribe (RFC 8058) in the headers, and a visible link | `lib/email.ts` | `links` "one-click unsubscribe" |
| Unsubscribed within 2 days (Yahoo) | At once | `links` "one-click unsubscribe" |
| Spam complaints under 0.3%, better under 0.1% | People who complain or bounce are never mailed again, once `RESEND_WEBHOOK_SECRET` is set. Watch the rate in Google Postmaster Tools | `webhook` |
| Under about 100 KB, so Gmail does not hide the unsubscribe link | Warning in the preview email and dashboard | `content` "a long real issue" |

## What has not been tested

- Real mail apps. The emails were checked in Chromium at 320, 390 and 700 pixels, in light, dark and an imitation of forced dark. Outlook on Windows, Apple Mail, Gmail, Yahoo and QQ Mail need a real test send.
- That Resend's DKIM signature covers the List-Unsubscribe headers, which one-click needs. Send one to a Gmail address, open "Show original", and look for `list-unsubscribe` in the `h=` list of the DKIM signature.
