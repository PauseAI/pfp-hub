import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView } from '@/components/messages/view'
import { getChannel, listChannels } from '@/data/messages'
import { requireInHub } from '@/lib/session'

// A channel (the vault's project ",implement messaging in the hub", Spec 23): at its group's
// id, with its messages and the box to write in; on a laptop beside the list. For whoever may
// open it (rule 56): for anybody else there is no such page.
export default async function ChannelPage({ params }: PageProps<'/messages/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  // Before anything is read: what is written from here on, the signal tells (components/messages/live.tsx).
  const now = new Date()
  const [channel, channels] = await Promise.all([getChannel(person, id), listChannels(person)])
  if (!channel) notFound()
  return (
    <HubFrame person={person} tab="messages" fill>
      <MessagesView person={person} channels={channels} open={channel} now={now} />
    </HubFrame>
  )
}
