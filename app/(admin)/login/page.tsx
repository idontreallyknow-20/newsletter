import type { Metadata } from 'next'
import Login from '@/components/admin/Login'

export const metadata: Metadata = { title: 'Sign in' }

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from = '' } = await searchParams
  // Only ever back to a page on this site.
  return (
    <main id="main" className="login">
      <a className="head-mark" href="/">Daily<span className="dot" />Brief</a>
      <h1>Sign in</h1>
      <Login from={/^\/(?![/\\])/.test(from) ? from : '/dashboard'} />
    </main>
  )
}
