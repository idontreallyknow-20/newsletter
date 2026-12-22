import type { Metadata, Viewport } from 'next'
import { Toaster } from 'react-hot-toast'
import DashboardShell from '@/components/DashboardShell'
import { fonts } from '@/app/fonts'
import './globals.css'

export const metadata: Metadata = { title: { default: 'Dashboard', template: '%s | Daily Brief dashboard' }, robots: { index: false, follow: false } }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#101a38' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" suppressHydrationWarning className={fonts}>
      <body>
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <DashboardShell>{children}</DashboardShell>
        <Toaster position="bottom-center" />
      </body>
    </html>
  )
}
