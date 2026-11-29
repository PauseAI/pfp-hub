'use client'

import Link from 'next/link'
import { button, Stamp } from '@/components/ui'
import { whenLabel } from '@/lib/format'
import { at, messagesPage } from '@/lib/links'
import { NOW, PEOPLE, RALLY_TASKS, repliesTo, unreadIn, type PersonId, type View } from '@/world'
import { Icon, type IconName } from '../icon'
import { preview } from './lists'
import { Avatar, NewPill, RichText } from './parts'
import { useMessaging } from './store'

const HUB_ICON: Record<string, IconName> = { joined: 'join', done: 'check', overdue: 'clock' }

/**
 * A team's or a project's channel on its page, for its members (Spec 15): its last three
 * messages as the channel shows them, replies in threads left out, how many are unread, and
 * "Open channel". Every message opens the channel.
 */
export function ChannelPreview({ view, slug }: { view: View; slug: string }) {
  const { conversations, seen, me } = useMessaging(view)
  const conversation = conversations.find((each) => each.id === slug)
  if (!conversation) return null
  const last = conversation.messages.filter((message) => !message.thread).slice(-3)
  const unread = unreadIn(conversation, seen, me.id)
  const href = at(view.state, messagesPage(conversation.page))
  return (
    <section className="mt-[22px] panel overflow-hidden" data-testid="channel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2.5 text-xl leading-tight font-extrabold tracking-[-0.01em]">
          <Icon name="message" className="text-blue" /> Channel
          {unread > 0 && <NewPill count={unread} />}
        </h2>
        <Link
          href={href}
          className={`${button.secondary} min-w-[150px]`}
          data-testid="open-channel"
        >
          Open channel
        </Link>
      </div>
      <ul>
        {last.map((message) => {
          const when = whenLabel(message.at, NOW)
          const replies = repliesTo(conversation, message.id).length
          const task = RALLY_TASKS.find((each) => each.slug === message.task)
          return (
            <li key={message.id} className="border-t border-line" data-testid="channel-message">
              <Link href={href} className="flex gap-3 px-4 py-2.5 hover:bg-paper-2 sm:px-5">
                {message.hub ? (
                  <>
                    <span className="grid w-7 flex-none place-items-center text-lg">
                      <Icon name={HUB_ICON[message.hub.kind]} />
                    </span>
                    <p className="min-w-0 text-[15px] text-muted">
                      {preview(message, me.id)}{' '}
                      <span className="ml-1 text-[13px] whitespace-nowrap">{when}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <Avatar name={PEOPLE[message.by as PersonId].name} size={28} />
                    <div className="min-w-0 flex-1 text-[15px]">
                      <p className="flex flex-wrap items-center gap-x-2">
                        <span className="font-extrabold">
                          {PEOPLE[message.by as PersonId].name}
                        </span>
                        <span className="text-[13px] text-muted">{when}</span>
                        {message.announcement && <Stamp>Announcement</Stamp>}
                      </p>
                      {task && <p className="font-bold">{task.title}</p>}
                      <div className="line-clamp-2">
                        <RichText text={message.text} members={conversation.members} />
                      </div>
                      {replies > 0 && (
                        <p className="mt-0.5 text-[13px] font-bold text-blue">
                          {replies} {replies === 1 ? 'reply' : 'replies'}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
