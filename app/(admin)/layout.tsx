import type { Metadata, Viewport } from 'next'
import { fonts } from '@/app/fonts'
import Shell from '@/components/admin/Shell'
import '@/app/site.css'
import '@/app/kit.css'
import './admin.css'

export const metadata: Metadata = { title: { default: 'Dashboard', template: '%s | Daily Brief dashboard' }, robots: { index: false, follow: false } }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f1527' }

/** Always the night palette: this gets opened in the dark. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA" className={`${fonts} night`}>
      <body><Shell>{children}</Shell></body>
    </html>
  )
}
