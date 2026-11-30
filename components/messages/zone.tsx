'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { ZONE_COOKIE } from '@/lib/zone'

// The reader's time zone (the vault's project ",implement messaging in the hub", Spec 15;
// lib/zone.ts): the browser's own, noted in a cookie as the theme is, which the server words
// every time in. A page worded in another asks once to be worded again.

/**
 * `zone`: the time zone the server worded this page's times in. `again`: the page asks to be
 * worded again at once, as Messages does; a page whose own forms a fresh render could meet
 * halfway (a task's, with its discussion) notes it for its next render alone.
 */
export function ZoneNote({ zone, again = true }: { zone: string; again?: boolean }) {
  const router = useRouter()
  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!own || own === zone) return
    const noted = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith(`${ZONE_COOKIE}=`))
      ?.slice(ZONE_COOKIE.length + 1)
    // A zone's name holds nothing that a cookie may not.
    document.cookie = `${ZONE_COOKIE}=${own}; path=/; max-age=31536000; samesite=lax`
    // Noted already, and worded in another all the same: the server knows no such zone, and
    // asking again would change nothing.
    if (again && noted !== own) router.refresh()
  }, [zone, again, router])
  return null
}
