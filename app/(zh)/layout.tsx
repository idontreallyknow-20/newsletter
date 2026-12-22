import type { ReactNode } from 'react'
import Page, { siteMetadata, siteViewport } from '@/components/site/Page'

export const metadata = siteMetadata('zh')
export const viewport = siteViewport

export default function Layout({ children }: { children: ReactNode }) {
  return <Page lang="zh">{children}</Page>
}
