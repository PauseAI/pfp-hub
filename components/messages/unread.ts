'use client'

import { useSyncExternalStore } from 'react'

// How many conversations are unread, shared by Messages (which counts them as the member
// reads) and the count beside the tab in the top bar.

let count: number | null = null
const listeners = new Set<() => void>()

export function setUnreadCount(next: number) {
  if (next === count) return
  count = next
  for (const listener of listeners) listener()
}

export function useUnreadCount(initial: number): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => count ?? initial,
    () => initial,
  )
}
