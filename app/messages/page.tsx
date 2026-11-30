import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { listConversations } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// Messages (the vault's project ",implement messaging in the hub", Spec 23): the list of one's
// conversations; on a laptop beside "Pick a conversation". For whoever has messaging (rule
// 55): for anybody else there is no such page.
export default async function MessagesPage() {
  const person = await requireInHub()
  const now = new Date()
  const [list, zone] = await Promise.all([listConversations(person), zoneOf(person)])
  if (!list) notFound()
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, null)}>
      <MessagesView person={person} list={list} open={null} now={now} zone={zone} />
    </HubFrame>
  )
}
