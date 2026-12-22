import { card } from '@/app/share/card'

export { size, contentType } from '@/app/share/card'
export const alt = 'Daily Brief：每天早上7点前，\n讲清楚经济和AI'
export default function Image() { return card({ title: '每天早上7点前，\n讲清楚经济和AI', foot: 'dailybriefhq.com', zh: true }) }
