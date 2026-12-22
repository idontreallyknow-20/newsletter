import { buildIndex } from '@/lib/find-index'

export const revalidate = 300
export async function GET() { return Response.json(await buildIndex('zh')) }
