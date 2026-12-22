'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { ask, why } from './ask'
import Say, { say } from './Say'

const MAIN = [
  { href: '/dashboard', label: 'Today' },
  { href: '/preview', label: 'Preview' },
  { href: '/compose/en', label: 'Write', under: '/compose' },
  { href: '/subscribers', label: 'Readers' },
]
const REST = [
  { href: '/history', label: 'Sent' },
  { href: '/schedule', label: 'Schedule' },
  { href: '/settings', label: 'Settings' },
]

/** Ends the session on every device, and the button says so. */
async function signOut() {
  try { await ask('/api/logout', {}); window.location.assign('/login') } catch (err) { say(why(err), true) }
}

/** Every signed-in page sits in this. On a phone the main links are under the thumb. */
export default function Desk({ children }: { children: ReactNode }) {
  const path = usePathname()
  const link = (n: { href: string; label: string; under?: string }) => <Link key={n.href} href={n.href} aria-current={path === n.href || (n.under && path.startsWith(n.under)) ? 'page' : undefined}>{n.label}</Link>
  return (
    <>
      <a className="jump" href="#main">Skip to the page</a>
      <header className="desk-head">
        <Link className="head-mark" href="/dashboard">Daily<span className="dot" />Brief</Link>
        <nav className="desk-nav" aria-label="Dashboard">{MAIN.map(link)}</nav>
        <nav className="desk-rest" aria-label="More">{REST.map(link)}<a href="/">Site</a><button type="button" onClick={signOut}>Sign out everywhere</button></nav>
      </header>
      <main id="main" className="desk-main">{children}</main>
      <Say />
    </>
  )
}
