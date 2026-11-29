import { pagesOf } from '@/app/pages'
import { HubFrame } from '@/components/hub-frame'
import { MessagesApp } from '@/components/messages/app'
import type { View } from '@/world'

/**
 * The Messages tab (Spec 5–14, 19). One page in the browser, which every address of Messages
 * opens at its own conversation or thread (`page`) and which moves between them without
 * loading a page, so that what is read, sent or reacted stays until a reload. `pages`: the
 * prototype's other pages, so that a link to a person, a team, a project or a task is a link
 * only where the prototype has that page.
 */
export function MessagesScreen({ view, page }: { view: View; page: string }) {
  const pages = Object.keys(pagesOf(view.state)).filter((other) => !other.startsWith('messages'))
  return (
    <HubFrame view={view} tab="messages" fill>
      <MessagesApp view={view} start={page} pages={pages} />
    </HubFrame>
  )
}
