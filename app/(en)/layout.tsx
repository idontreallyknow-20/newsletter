import type { ReactNode } from 'react'
import Page, { siteMetadata, siteViewport } from '@/components/site/Page'

export const metadata = siteMetadata('en')
export const viewport = siteViewport

export default function Layout({ children }: { children: ReactNode }) {
  return <Page lang="en">{children}</Page>
}
