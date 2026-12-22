'use client'

import { useEffect, useState } from 'react'
import { SKY, type Lang } from '@/lib/copy'

/** How long until the next issue, over a weekend at most. The page says 7:00 until a browser can count. */
export default function Countdown({ lang, at }: { lang: Lang; at: number }) {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    const count = () => setLeft(Math.ceil((at - Date.now()) / 60000))
    count()
    const id = setInterval(count, 15000)
    return () => clearInterval(id)
  }, [at])
  return <span className="day-wait">{left && left > 0 && left < 4320 ? SKY[lang].wait(Math.floor(left / 60), left % 60) : SKY[lang].nextAt}</span>
}
