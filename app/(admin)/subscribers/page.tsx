import type { Metadata } from 'next'
import Readers from '@/components/admin/Readers'

export const metadata: Metadata = { title: 'Readers' }

export default function Page() { return <Readers /> }
