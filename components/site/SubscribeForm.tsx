import type { Lang } from '@/lib/copy'
import { sendingDay } from '@/lib/sending-day'
import JoinForm from './JoinForm'

/** The sign-up form, told which weekday the weekly issue goes out. */
export default async function SubscribeForm(props: { lang: Lang; id: string; latest?: { href: string; title: string } }) {
  return <JoinForm {...props} day={await sendingDay()} />
}
