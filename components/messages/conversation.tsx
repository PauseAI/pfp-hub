'use client'

import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react'
import { dayLine } from '@/lib/format'
import { groupPage, messagesPage, personPage } from '@/lib/links'
import {
  channelMessages,
  NOW,
  repliesTo,
  tasksOf,
  unreadReplies,
  type Conversation as ConversationData,
  type Message,
  type Person,
  type PersonId,
} from '@/world'
import { Icon } from '../icon'
import { NotifyChoice } from './notify'
import type { Actions } from './store'
import {
  AboutCard,
  Avatar,
  BackButton,
  Composer,
  GroupMark,
  MessageItem,
  PageLink,
  PaneHead,
  type Draft,
} from './parts'

/**
 * Keeps a pane scrolled to its newest message as it opens, as messages come, and once the "New"
 * line stands, which comes a moment after the messages (`newSince`).
 */
function useBottom(count: number, newSince?: string) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bottom = () => {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
    }
    bottom()
    // Again once the fonts are in, which makes the lines longer.
    document.fonts.ready.then(bottom)
  }, [count, newSince])
  return ref
}

/** Messages in order, with a line above each day and a red "New" line above the first unread. */
export function MessageRun({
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
      !message.task &&
      !message.card &&
      !message.alsoInChannel &&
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

/**
 * What a channel's box sends (Spec 8): a message linked to a task starts the task's thread, or
 * is a reply there, also sent to the channel, where the task has one.
 */
export function channelMessage(conversation: ConversationData, draft: Draft): Partial<Message> {
  const extra: Partial<Message> = { file: draft.file }
  if (!draft.task) return extra
  const root = conversation.messages.find(
    (message) => message.task === draft.task && !message.thread,
  )
  return root ? { ...extra, thread: root.id, alsoInChannel: true } : { ...extra, task: draft.task }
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
  const roots = channelMessages(conversation)
  const scroller = useBottom(roots.length, newSince)
  const group = conversation.group
  const other = conversation.other
  return (
    <>
      <PaneHead>
        <BackButton to={messagesPage()} actions={actions} />
        {group ? <GroupMark kind={group.kind} /> : <Avatar name={other!.name} />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
            <PageLink
              page={group ? groupPage(group) : personPage(other!.id, me.id)}
              actions={actions}
            >
              {conversation.name}
            </PageLink>
          </h1>
          {group && (
            <p className="text-[13px] leading-snug text-muted" data-testid="channel-line">
              {group.kind === 'team' ? 'Team' : 'Project'} ·{' '}
              {group.count ?? conversation.members.length} members
            </p>
          )}
        </div>
        <NotifyChoice conversation={conversation} setNotify={actions.setNotify} />
      </PaneHead>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pb-3" data-testid="messages">
        {roots.length === 0 && other && (
          <div className="flex flex-col items-center gap-2 px-6 pt-14 text-center">
            <Avatar name={other.name} size={64} />
            <p className="text-xl font-extrabold">{other.name}</p>
            <p className="text-muted">{other.town}</p>
            {conversation.card && <AboutCard about={conversation.card} actions={actions} />}
          </div>
        )}
        <MessageRun
          messages={roots}
          newSince={newSince}
          me={me.id}
          render={(message, follows) => {
            const replies = message.thread ? [] : repliesTo(conversation, message.id)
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
      <Composer
        conversation={conversation}
        me={me}
        placeholder={`Message ${group ? conversation.name : other!.name.split(' ')[0]}`}
        tasks={group ? tasksOf(group.slug) : []}
        send={(draft) =>
          actions.send(conversation, draft.text, channelMessage(conversation, draft))
        }
      />
    </>
  )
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
  const scroller = useBottom(replies.length, newSince)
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
        {replies.length > 0 && (
          <p className="my-2 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5">
            {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
            <span className="h-px flex-1 bg-line" />
          </p>
        )}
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
        alsoTo={conversation.name}
        send={(draft) =>
          actions.send(conversation, draft.text, {
            thread: root,
            alsoInChannel: draft.alsoInChannel,
            file: draft.file,
          })
        }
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
