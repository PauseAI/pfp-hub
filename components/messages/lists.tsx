'use client'

import type { ReactNode } from 'react'
import { button } from '@/components/ui'
import { firstNameOf, whenLabel } from '@/lib/format'
import { messagesPage, THREADS } from '@/lib/links'
import {
  followedThreads,
  isUnread,
  NOW,
  PEOPLE,
  RALLY_TASKS,
  repliesTo,
  unreadIn,
  unreadReplies,
  type Conversation,
  type Message,
  type PersonId,
} from '@/world'
import { Icon } from '../icon'
import type { Actions } from './app'
import { Avatar, BackButton, Go, GroupMark, MaybeLink, PaneHead } from './parts'

/** What a list says of a message: who and what, on one line. */
function preview(message: Message, me: PersonId): string {
  if (message.hub) {
    const who = PEOPLE[message.hub.who].name
    if (message.hub.kind === 'joined') return `${who} joined`
    const task = RALLY_TASKS.find((each) => each.slug === (message.hub as { task: string }).task)
    return message.hub.kind === 'done'
      ? `${who} marked ${task?.title} done`
      : `${task?.title} is overdue`
  }
  const by = message.by === me ? 'You' : firstNameOf(PEOPLE[message.by as PersonId].name)
  return `${by}: ${message.text.replace(/\s+/g, ' ')}`
}

function Count({ count }: { count: number }) {
  return count > 0 ? (
    <span
      className="inline-grid min-w-5 flex-none place-items-center rounded-full bg-blue px-1.5 text-xs leading-5 font-extrabold text-paper"
      data-testid="row-count"
    >
      {count}
    </span>
  ) : null
}

function Row({
  page,
  mark,
  name,
  line,
  when,
  count,
  bold,
  current,
  actions,
  testId,
}: {
  page: string
  mark: ReactNode
  name: string
  line?: string
  when?: string
  count: number
  bold: boolean
  current: boolean
  actions: Actions
  testId: string
}) {
  return (
    <Go
      page={page}
      actions={actions}
      className={`flex items-center gap-3 px-4 py-2.5 lg:px-3 lg:py-2 ${current ? 'bg-blue-tint' : 'hover:bg-paper'} lg:mx-2 lg:rounded-control`}
      testId={testId}
    >
      {mark}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`min-w-0 flex-1 truncate ${bold ? 'font-extrabold' : 'font-semibold'}`}>
            {name}
          </span>
          {when && (
            <span className={`flex-none text-[12px] ${bold ? 'font-bold text-ink' : 'text-muted'}`}>
              {when}
            </span>
          )}
        </span>
        {line && (
          <span className="flex items-center gap-2">
            <span className={`min-w-0 flex-1 truncate text-sm ${bold ? 'text-ink' : 'text-muted'}`}>
              {line}
            </span>
            <Count count={count} />
          </span>
        )}
      </span>
      {!line && <Count count={count} />}
    </Go>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 className="px-4 pt-5 pb-1.5 text-[12px] font-extrabold tracking-[0.08em] text-muted uppercase lg:px-5">
      {children}
    </h2>
  )
}

/**
 * The left pane on a laptop, Messages' first screen on a phone (Spec 8): Threads, then Teams,
 * Projects and Direct messages; an unread one bold, with its count.
 */
export function ConversationList({
  conversations,
  all,
  open,
  seen,
  me,
  actions,
}: {
  conversations: Conversation[]
  all: Conversation[]
  open: string | null
  seen: Record<string, string>
  me: PersonId
  actions: Actions
}) {
  const threads = followedThreads(all, me)
  const unreadThreads = threads.filter(
    ({ conversation, root }) => unreadReplies(conversation, root.id, seen, me) > 0,
  ).length
  const last = (conversation: Conversation) =>
    conversation.messages.filter((message) => !message.thread).at(-1)
  const row = (conversation: Conversation) => {
    const message = last(conversation)
    return (
      <Row
        key={conversation.id}
        page={messagesPage(conversation.page)}
        mark={
          conversation.group ? (
            <GroupMark kind={conversation.group.kind} />
          ) : (
            <Avatar name={conversation.name} />
          )
        }
        name={conversation.name}
        line={message ? preview(message, me) : undefined}
        when={message ? whenLabel(message.at, NOW) : undefined}
        count={unreadIn(conversation, seen, me)}
        bold={isUnread(conversation, seen, me)}
        current={open === conversation.id}
        actions={actions}
        testId={`row-${conversation.page.replace('/', '-')}`}
      />
    )
  }
  const sections: [string, Conversation[]][] = [
    ['Teams', conversations.filter((each) => each.kind === 'team')],
    ['Projects', conversations.filter((each) => each.kind === 'project')],
    [
      'Direct messages',
      conversations
        .filter((each) => each.kind === 'dm')
        .sort((a, b) => (last(b)?.at ?? NOW).localeCompare(last(a)?.at ?? NOW)),
    ],
  ]
  return (
    <nav className="pb-6" aria-label="Conversations">
      <h1 className="px-4 pt-5 pb-2 text-[28px] leading-none font-black tracking-[-0.03em] text-blue lg:px-5">
        Messages
      </h1>
      {threads.length > 0 && (
        <div className="mt-2">
          <Row
            page={messagesPage(THREADS)}
            mark={
              <span className="grid size-9 flex-none place-items-center rounded-full bg-paper text-lg text-blue ring-1 ring-line">
                <Icon name="threads" />
              </span>
            }
            name="Threads"
            count={unreadThreads}
            bold={unreadThreads > 0}
            current={open === THREADS}
            actions={actions}
            testId="row-threads"
          />
        </div>
      )}
      {sections.map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title}>
              <Heading>{title}</Heading>
              {list.map(row)}
            </section>
          ),
      )}
    </nav>
  )
}

/** "Threads": the threads the member wrote in or was mentioned in, unread first (Spec 8). */
export function ThreadsPane({
  conversations,
  seen,
  me,
  actions,
}: {
  conversations: Conversation[]
  seen: Record<string, string>
  me: PersonId
  actions: Actions
}) {
  const threads = followedThreads(conversations, me)
    .map(({ conversation, root }) => {
      const replies = repliesTo(conversation, root.id)
      return {
        conversation,
        root,
        replies,
        unread: unreadReplies(conversation, root.id, seen, me),
        last: replies[replies.length - 1],
      }
    })
    .sort(
      (a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.last.at.localeCompare(a.last.at),
    )
  return (
    <>
      <PaneHead>
        <BackButton to={messagesPage()} actions={actions} />
        <span className="grid size-9 flex-none place-items-center rounded-full bg-blue-tint text-lg text-blue">
          <Icon name="threads" />
        </span>
        <h1 className="flex-1 text-xl font-extrabold">Threads</h1>
      </PaneHead>
      <div className="min-h-0 flex-1 overflow-y-auto bg-paper-2 p-3 sm:p-5" data-testid="threads">
        <ul className="mx-auto flex max-w-[680px] flex-col gap-3">
          {threads.map(({ conversation, root, replies, unread, last }) => {
            const task = RALLY_TASKS.find((each) => each.slug === root.task)
            return (
              <li key={root.id}>
                <Go
                  page={messagesPage(conversation.page, root.id)}
                  actions={actions}
                  className="block panel px-4 py-3.5 hover:border-line-strong hover:shadow-md"
                  testId="thread-card"
                >
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <span className="min-w-0 flex-1 truncate font-bold">{conversation.name}</span>
                    {unread > 0 && (
                      <span className="flex-none rounded-full bg-blue px-2 text-xs leading-5 font-extrabold text-paper">
                        {unread} new
                      </span>
                    )}
                  </span>
                  {task && (
                    <span className="mt-1 block font-extrabold text-blue">{task.title}</span>
                  )}
                  <span className={`mt-1 line-clamp-2 ${unread > 0 ? 'font-semibold' : ''}`}>
                    {preview(root, me)}
                  </span>
                  <span className="mt-2 flex items-center gap-2 text-sm text-muted">
                    <Icon name="threads" className="text-blue" />
                    {replies.length} {replies.length === 1 ? 'reply' : 'replies'} · last{' '}
                    {last.by === 'hub' ? 'from the hub' : firstNameOf(PEOPLE[last.by].name)},{' '}
                    {whenLabel(last.at, NOW)}
                  </span>
                </Go>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

/**
 * Messages for a member in no team or project (Spec 19): what gets them a channel, and "Ask the
 * PFP team" (Spec 18). `wide`: in the middle of a laptop's Messages.
 */
export function EmptyMessages({
  pfpTeam,
  actions,
  wide = false,
}: {
  pfpTeam: Conversation
  actions: Actions
  wide?: boolean
}) {
  const find = (page: string, label: string, className: string) => (
    <MaybeLink page={page} actions={actions} className={className}>
      {label}
    </MaybeLink>
  )
  return (
    <div
      className={wide ? 'mx-auto max-w-[560px] px-6 pt-16' : 'px-4 pt-5 pb-8'}
      data-testid="empty"
    >
      {!wide && (
        <h1 className="pb-5 text-[28px] leading-none font-black tracking-[-0.03em] text-blue">
          Messages
        </h1>
      )}
      <div className="panel p-5 sm:p-6">
        <p className="text-[22px] leading-tight font-extrabold tracking-[-0.02em] text-blue">
          No channels yet
        </p>
        <p className="mt-2">Every team and project has a channel. Join one and you’re in it.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {find('projects', 'Find a project', button.primary)}
          {find('teams', 'Find a local team', 'text-[15px] font-bold underline')}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 panel p-5 sm:p-6">
        <p className="min-w-0 flex-1 basis-48 font-bold">A question about anything?</p>
        <Go
          page={messagesPage(pfpTeam.page)}
          actions={actions}
          className={button.secondary}
          testId="ask-pfp-team"
        >
          Ask the PFP team
        </Go>
      </div>
    </div>
  )
}
