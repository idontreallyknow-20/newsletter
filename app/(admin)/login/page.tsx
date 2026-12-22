import type { Metadata } from 'next'
import Login from '@/components/admin/Login'
import { returnTo } from '@/lib/return-to'

export const metadata: Metadata = { title: 'Sign in' }

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams
  return (
    <main id="main" className="login">
      <a className="head-mark" href="/">Daily<span className="dot" />Brief</a>
      <h1>Sign in</h1>
      <Login from={returnTo(typeof from === 'string' ? from : null)} />
    </main>
  )
}
