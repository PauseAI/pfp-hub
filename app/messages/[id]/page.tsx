import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { getChannel, listConversations } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// A channel (the vault's project ",implement messaging in the hub", Spec 13, 23): at its
// group's id, with its messages, from the one `from` names where "Show earlier messages" led,
// and the box to write in; on a laptop beside the list. For whoever may open it (rule 56): for
// anybody else there is no such page.
export default async function ChannelPage({ params, searchParams }: PageProps<'/messages/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  const { from } = await searchParams
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [channel, list, zone] = await Promise.all([
    getChannel(person, id, typeof from === 'string' ? from : null),
    listConversations(person),
    zoneOf(person),
  ])
  if (!channel || !list) notFound()
  const open = { channel }
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, open)}>
      <MessagesView person={person} list={list} open={open} now={now} zone={zone} />
    </HubFrame>
  )
}
