import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { getDm, listConversations } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// A direct message (the vault's project ",implement messaging in the hub", Spec 5, 13, 23): at
// the other person's id, with its messages, from the one `from` names where "Show earlier
// messages" led, and the box to write in; on a laptop beside the list. With anybody who has
// messaging, also before its first message; for its two people alone (rule 57): for anybody
// else, and with whoever has no messaging and no message yet, there is no such page.
export default async function DmPage({ params, searchParams }: PageProps<'/messages/dm/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  const { from } = await searchParams
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [dm, list, zone] = await Promise.all([
    getDm(person, id, typeof from === 'string' ? from : null),
    listConversations(person),
    zoneOf(person),
  ])
  if (!dm || !list) notFound()
  const open = { dm }
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, open)}>
      <MessagesView person={person} list={list} open={open} now={now} zone={zone} />
    </HubFrame>
  )
}
