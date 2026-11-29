'use client'

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { dayLine } from '@/lib/format'
import { groupPage, messagesPage, personPage } from '@/lib/links'
import {
  NOW,
  PFP_TEAM,
  repliesTo,
  unreadReplies,
  type Conversation as ConversationData,
  type Message,
  type Notify,
  type Person,
  type PersonId,
} from '@/world'
import { Icon } from '../icon'
import type { Actions } from './app'
import {
  Avatar,
  BackButton,
  Composer,
  GroupMark,
  MaybeLink,
  MessageItem,
  PaneHead,
  QuestionCard,
} from './parts'

/** Keeps a pane scrolled to its newest message as it opens and as messages come. */
function useBottom(count: number) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bottom = () => {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
    }
    bottom()
    // Again once the fonts are in, which makes the lines longer.
    document.fonts.ready.then(bottom)
  }, [count])
  return ref
}

/** Messages in order, with a line above each day and a red "New" line above the first unread. */
function MessageRun({
  messages,
  newSince,
  me,
  render,
}: {
  messages: Message[]
  newSince?: string
  me: PersonId
  render: (message: Message, follows: boolean) => ReactNode
}) {
  const firstNew = newSince
    ? messages.find((message) => message.at > newSince && message.by !== me)
    : undefined
  return messages.map((message, index) => {
    const before = messages[index - 1]
    const day = !before || before.at.slice(0, 10) !== message.at.slice(0, 10)
    const fresh = message === firstNew
    const follows =
      !day &&
      !fresh &&
      before.by === message.by &&
      !before.hub &&
      !before.announcement &&
      !message.announcement &&
      !message.task &&
      !message.card &&
      Date.parse(message.at) - Date.parse(before.at) < 10 * 60_000
    return (
      <Fragment key={message.id}>
        {day && (
          <p className="my-3 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5">
            <span className="h-px flex-1 bg-line" />
            {dayLine(message.at, NOW)}
            <span className="h-px flex-1 bg-line" />
          </p>
        )}
        {fresh && (
          <p
            className="my-1 flex items-center gap-3 px-4 text-[13px] font-extrabold text-red sm:px-5"
            data-testid="new-line"
          >
            <span className="h-px flex-1 bg-red" />
            New
          </p>
        )}
        {render(message, follows)}
      </Fragment>
    )
  })
}

const NOTIFY: Record<Notify, { short: string; long: string }> = {
  all: { short: 'Everything', long: 'Everything' },
  mentions: { short: 'Mentions & replies', long: 'Mentions, replies and announcements' },
  announcements: { short: 'Announcements', long: 'Announcements only' },
}

/** Which of a channel's messages reach the member by email (Spec 13). */
function NotifyChoice({
  conversation,
  actions,
}: {
  conversation: ConversationData
  actions: Actions
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative flex-none">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-control border border-line-strong px-2.5 text-[14px] font-bold hover:border-ink"
        aria-expanded={open}
        title="Email me about"
        data-testid="notify"
      >
        <Icon name="bell" className="text-blue" />
        <span className="hidden sm:inline">{NOTIFY[conversation.notify].short}</span>
        <Icon name="down" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className="absolute top-11 right-0 z-30 w-[290px] panel py-2 shadow-xl"
            data-testid="notify-menu"
          >
            <p className="px-4 pt-1 pb-2 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
              Email me about
            </p>
            {(Object.keys(NOTIFY) as Notify[]).map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-[15px] font-semibold hover:bg-paper-2"
              >
                <input
                  type="radio"
                  name={`notify-${conversation.id}`}
                  checked={conversation.notify === value}
                  onChange={() => {
                    actions.setNotify(conversation, value)
                    setOpen(false)
                  }}
                  className="size-4 accent-[var(--color-blue)]"
                />
                <span>
                  {NOTIFY[value].long}
                  {value === 'mentions' && (
                    <span className="font-normal whitespace-nowrap text-muted"> (default)</span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** The middle pane: a channel or a DM, its head, its messages, the box to write in. */
export function Conversation({
  conversation,
  me,
  seen,
  newSince,
  actions,
}: {
  conversation: ConversationData
  me: Person
  seen: Record<string, string>
  newSince?: string
  actions: Actions
}) {
  const roots = conversation.messages.filter((message) => !message.thread)
  const scroller = useBottom(roots.length)
  const group = conversation.group
  const other = conversation.other
  const canPost = !conversation.announcementsOnly || conversation.manages
  return (
    <>
      <PaneHead>
        <BackButton to={messagesPage()} actions={actions} />
        {group ? <GroupMark kind={group.kind} /> : <Avatar name={other!.name} />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
            <MaybeLink page={group ? groupPage(group) : personPage(other!.id)} actions={actions}>
              {conversation.name}
            </MaybeLink>
          </h1>
          {group ? (
            <p className="truncate text-[13px] text-muted" data-testid="channel-line">
              {group.kind === 'team' ? 'Team' : 'Project'} ·{' '}
              {group.count ?? conversation.members.length} members
              {conversation.announcementsOnly && ' · Announcements only'}
            </p>
          ) : (
            <p
              className="flex items-center gap-1.5 text-[13px] text-muted"
              data-testid="dm-privacy"
            >
              <Icon name="lock" className="flex-none" />
              <span>Only the two of you. PFP’s admins see it if one of you reports it.</span>
            </p>
          )}
        </div>
        {group && <NotifyChoice conversation={conversation} actions={actions} />}
      </PaneHead>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pb-3" data-testid="messages">
        {roots.length === 0 && other && (
          <div className="flex flex-col items-center gap-2 px-6 pt-14 text-center">
            <Avatar name={other.name} size={64} />
            <p className="text-xl font-extrabold">{other.name}</p>
            <p className="text-muted">{other.id === PFP_TEAM ? 'PFP team' : other.town}</p>
            {conversation.card && <QuestionCard slug={conversation.card} actions={actions} />}
          </div>
        )}
        <MessageRun
          messages={roots}
          newSince={newSince}
          me={me.id}
          render={(message, follows) => {
            const replies = repliesTo(conversation, message.id)
            return (
              <MessageItem
                message={message}
                conversation={conversation}
                me={me}
                actions={actions}
                follows={follows}
                replies={
                  replies.length > 0
                    ? {
                        count: replies.length,
                        unread: unreadReplies(conversation, message.id, seen, me.id),
                        last: replies[replies.length - 1],
                        who: [
                          ...new Set(
                            replies
                              .map((reply) => reply.by)
                              .filter((by): by is PersonId => by !== 'hub')
                              .reverse(),
                          ),
                        ],
                      }
                    : undefined
                }
              />
            )
          }}
        />
      </div>
      {canPost ? (
        <Composer
          conversation={conversation}
          me={me}
          placeholder={`Message ${group ? conversation.name : firstName(other!.name)}`}
          announce={conversation.manages && !conversation.announcementsOnly}
          send={(text, announcement) =>
            actions.send(conversation, text, {
              announcement: announcement || conversation.announcementsOnly ? true : undefined,
            })
          }
        />
      ) : (
        <p
          className="flex flex-none items-center gap-2 border-t border-line bg-paper-2 px-4 py-4 text-[15px] text-muted sm:px-5"
          data-testid="announcements-only"
        >
          <Icon name="megaphone" className="flex-none text-blue" />
          Only the project’s managers post here. Reply in an announcement’s thread.
        </p>
      )}
    </>
  )
}

function firstName(name: string) {
  return name.split(' ')[0]
}

/** The right pane on a laptop, a screen of its own on a phone: a message and its replies. */
export function ThreadPane({
  conversation,
  root,
  me,
  newSince,
  actions,
}: {
  conversation: ConversationData
  root: string
  me: Person
  newSince?: string
  actions: Actions
}) {
  const first = conversation.messages.find((message) => message.id === root)
  const replies = repliesTo(conversation, root)
  const scroller = useBottom(replies.length)
  const back = messagesPage(conversation.page)
  if (!first) return null
  return (
    <>
      <PaneHead>
        <BackButton to={back} actions={actions} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-extrabold">Thread</h2>
          <p className="truncate text-[13px] text-muted">{conversation.name}</p>
        </div>
        <button
          type="button"
          onClick={() => actions.back(back)}
          className="hidden size-9 cursor-pointer place-items-center rounded-full text-lg hover:bg-paper-2 lg:grid"
          aria-label="Close the thread"
          data-testid="close-thread"
        >
          <Icon name="close" />
        </button>
      </PaneHead>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pb-3" data-testid="thread">
        <div className="pt-1">
          <MessageItem
            message={first}
            conversation={conversation}
            me={me}
            actions={actions}
            inThread
          />
        </div>
        <p className="my-2 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5">
          {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
          <span className="h-px flex-1 bg-line" />
        </p>
        <MessageRun
          messages={replies}
          newSince={newSince}
          me={me.id}
          render={(message, follows) => (
            <MessageItem
              message={message}
              conversation={conversation}
              me={me}
              actions={actions}
              follows={follows}
              inThread
            />
          )}
        />
      </div>
      <Composer
        conversation={conversation}
        me={me}
        placeholder="Reply"
        send={(text) => actions.send(conversation, text, { thread: root })}
      />
    </>
  )
}

/** The middle of a laptop's Messages before a conversation is picked. */
export function Placeholder() {
  return (
    <div className="grid flex-1 place-items-center text-muted" data-testid="placeholder">
      <p className="flex flex-col items-center gap-3 text-[17px] font-semibold">
        <Icon name="message" className="text-4xl text-line-strong" />
        Pick a conversation
      </p>
    </div>
  )
}
