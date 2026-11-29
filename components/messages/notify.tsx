'use client'

import Link from 'next/link'
import { at, messagesPage } from '@/lib/links'
import type { Notify, View } from '@/world'
import { Icon } from '../icon'
import { GroupMark } from './parts'
import { useMessaging } from './store'

/** What a member picks per channel (Spec 13): in a channel's header and on the profile. */
export const NOTIFY: Record<Notify, { short: string; long: string }> = {
  all: { short: 'Everything', long: 'Everything' },
  mentions: { short: 'Mentions & replies', long: 'Mentions, replies and announcements' },
  announcements: { short: 'Announcements', long: 'Announcements only' },
}

/**
 * The profile's list of what comes by email (Spec 13): every channel the member is in with its
 * choice, which is the one in the channel's header, and the direct messages, which always come.
 */
export function NotifyList({ view }: { view: View }) {
  const { conversations, setNotify } = useMessaging(view)
  const row = 'flex flex-wrap items-center gap-x-4 gap-y-2 border-line px-4 py-3 not-first:border-t'
  const name = 'flex min-w-0 flex-1 basis-[220px] items-center gap-3 font-bold'
  return (
    <ul className="panel overflow-hidden" data-testid="notify-list">
      {conversations
        .filter((conversation) => conversation.group)
        .map((conversation) => (
          <li key={conversation.id} className={row} data-testid="notify-row">
            <span className={name}>
              <GroupMark kind={conversation.group!.kind} size={32} />
              <Link
                href={at(view.state, messagesPage(conversation.page))}
                className="min-w-0 hover:underline"
              >
                {conversation.name}
              </Link>
            </span>
            <select
              value={conversation.notify}
              onChange={(event) => setNotify(conversation, event.target.value as Notify)}
              className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45] sm:w-[330px]"
              aria-label={`Email me about ${conversation.name}`}
            >
              {(Object.keys(NOTIFY) as Notify[]).map((value) => (
                <option key={value} value={value}>
                  {NOTIFY[value].long}
                  {value === 'mentions' ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </li>
        ))}
      <li className={row} data-testid="notify-dms">
        <span className={name}>
          <span className="grid size-8 flex-none place-items-center rounded-full bg-blue-tint text-blue">
            <Icon name="message" />
          </span>
          Direct messages
        </span>
        <span className="w-full px-3 text-muted sm:w-[330px]">Always</span>
      </li>
    </ul>
  )
}
