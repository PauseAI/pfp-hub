import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { getDm, listConversations } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// A direct message (the vault's project ",implement messaging in the hub", Spec 5, 13, 23): at
// the other person's id, or at its own once they deleted their account (Spec 6), with its
// messages, from the one `from` names where "Show earlier messages" led, and the box to write
// in; on a laptop beside the list. With anybody who has messaging, also before its first
// message; for its two people alone (rule 57): for anybody else, and with whoever has no
// messaging and no message yet, there is no such page. `about` (a team's or project's id) or
// `feedback` (a piece of feedback's) names the card that the reader's next message carries
// (Spec 10; lib/links.ts, `dmPath`), and `edit` a message open to edit.
export default async function DmPage({ params, searchParams }: PageProps<'/messages/dm/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  const query = await searchParams
  const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : null)
  const from = one(query.from)
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [dm, list, zone] = await Promise.all([
    getDm(person, id, from, { group: one(query.about), feedback: one(query.feedback) }),
    listConversations(person),
    zoneOf(person),
  ])
  if (!dm || !list) notFound()
  const open = { dm, from }
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, open)}>
      <MessagesView
        person={person}
        list={list}
        open={open}
        now={now}
        zone={zone}
        edit={one(query.edit)}
      />
    </HubFrame>
  )
}
