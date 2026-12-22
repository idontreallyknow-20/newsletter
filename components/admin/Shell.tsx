'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { isAdminPath } from '@/lib/admin-paths'
import Desk from './Desk'

/** The sign-in page has no menu, because nothing on it would work yet. */
export default function Shell({ children }: { children: ReactNode }) {
  return isAdminPath(usePathname()) ? <Desk>{children}</Desk> : <>{children}</>
}
