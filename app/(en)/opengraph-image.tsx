import { card } from '@/app/share/card'

export { size, contentType } from '@/app/share/card'
export const alt = 'Daily Brief: the economy and AI, explained by 7 AM'
export default function Image() { return card({ title: 'The economy and AI, explained by 7 AM', foot: 'dailybriefhq.com', zh: false }) }
