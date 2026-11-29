'use client'

import { unreadTotal, type View } from '@/world'
import { useMessaging } from './store'

/** The number of unread conversations beside the Messages tab (Spec 8); nothing when none. */
export function TabCount({ view }: { view: View }) {
  const { conversations, seen, me } = useMessaging(view)
  const count = unreadTotal(conversations, seen, me.id)
  if (!count) return null
  return (
    <span
      className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-red px-1.5 text-xs leading-5 font-extrabold text-paper"
      data-testid="unread-count"
    >
      {count}
    </span>
  )
}
