import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { listConversations } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// Threads (the vault's project ",implement messaging in the hub"; its prototype's Spec 9, screen
// 4): the threads the person follows, each a card that opens it; on a laptop beside the list.
// For whoever has messaging (rule 55): for anybody else there is no such page.
export default async function ThreadsPage() {
  const person = await requireInHub()
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [list, zone] = await Promise.all([listConversations(person), zoneOf(person)])
  if (!list) notFound()
  const open = { threads: true } as const
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, open)}>
      <MessagesView person={person} list={list} open={open} now={now} zone={zone} />
    </HubFrame>
  )
}
