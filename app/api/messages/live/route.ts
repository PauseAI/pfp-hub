import { listWatched } from '@/data/messages'
import { connection, gone } from '@/lib/live'
import { currentPerson } from '@/lib/session'

// The signal's connection (the vault's project ",implement messaging in the hub", Spec 24;
// lib/live.ts; components/messages/live.tsx opens it): it tells a page of Messages that
// something changed in a conversation the person has in their list or open on that page, never
// what. proxy.ts does not run below /api: the person is asked here.

export const dynamic = 'force-dynamic'

/**
 * GET /api/messages/live?since=<moment>&open=<id>: `since` is the moment the page was rendered
 * at, by the hub's clock; `open` the conversation it has open, if any. Whoever is signed out
 * or has no messaging hears `gone`.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url)
  const person = await currentPerson()
  const topics = person && (await listWatched(person, searchParams.get('open')))
  if (!person || !topics) return gone()
  return connection(person.id, topics, Number(searchParams.get('since')) || 0, request.signal)
}
