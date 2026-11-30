import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MessagesView } from '@/components/messages/view'
import { listChannels } from '@/data/messages'
import { hasMessaging } from '@/data/rules'
import { requireInHub } from '@/lib/session'

// Messages (the vault's project ",implement messaging in the hub", Spec 23): the list of one's
// conversations; on a laptop beside "Pick a conversation". For whoever has messaging (rule
// 55): for anybody else there is no such page.
export default async function MessagesPage() {
  const person = await requireInHub()
  if (!hasMessaging(person)) notFound()
  const now = new Date()
  const channels = await listChannels(person)
  return (
    <HubFrame person={person} tab="messages" fill>
      <MessagesView person={person} channels={channels} open={null} now={now} />
    </HubFrame>
  )
}
