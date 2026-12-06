import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView, unreadCount, zoneOf } from '@/components/messages/view'
import { getChannel, getThread, listConversations } from '@/data/messages'
import { backTo } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A channel (the vault's project ",implement messaging in the hub", Spec 13, 23): at its
// group's id, with its messages, from the one `from` names where "Show earlier messages" led,
// and the box to write in; on a laptop beside the list; and the thread whose first message
// `thread` names, with its replies from the one `replies` names where "Show earlier replies"
// led, beside it on a laptop and a screen of its own on a phone, and the message `edit` names
// open to edit (the prototype's Spec 10); a thread opened from Threads leads back there
// (`back`, lib/links.ts). For whoever may read it (rule 56; of a local circle everyone in the
// hub, who joins it to write): for anybody else there is no such page. A thread that is not
// there leaves the channel alone.
export default async function ChannelPage({ params, searchParams }: PageProps<'/messages/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  const query = await searchParams
  const from = typeof query.from === 'string' ? query.from : null
  const first = typeof query.thread === 'string' ? query.thread : null
  const replies = typeof query.replies === 'string' ? query.replies : null
  const edit = typeof query.edit === 'string' ? query.edit : null
  const back = backTo(query.back)
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [channel, thread, list, zone] = await Promise.all([
    getChannel(person, id, from),
    first ? getThread(person, id, first, replies) : null,
    listConversations(person),
    zoneOf(person),
  ])
  if (!channel || !list) notFound()
  const open = { channel, thread, from, replies, back }
  return (
    <HubFrame person={person} tab="messages" fill unread={unreadCount(list, open)}>
      <MessagesView person={person} list={list} open={open} now={now} zone={zone} edit={edit} />
    </HubFrame>
  )
}
