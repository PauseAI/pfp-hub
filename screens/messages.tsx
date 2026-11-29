import { HubFrame } from '@/components/hub-frame'
import { MessagesApp } from '@/components/messages/app'
import type { View } from '@/world'

/**
 * The Messages tab (Spec 5–14, 19). One page in the browser, which every address of Messages
 * opens at its own conversation or thread (`page`) and which moves between them without
 * loading a page.
 */
export function MessagesScreen({ view, page }: { view: View; page: string }) {
  return (
    <HubFrame view={view} tab="messages" fill>
      <MessagesApp view={view} start={page} />
    </HubFrame>
  )
}
