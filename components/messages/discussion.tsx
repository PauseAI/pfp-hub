'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'
import { textLink } from '@/components/ui'
import { at, BASE_PATH, messagesPage } from '@/lib/links'
import { repliesTo, unreadReplies, type Conversation, type View } from '@/world'
import { Icon } from '../icon'
import { MessageRun } from './conversation'
import { Composer, MessageItem, Toast, type Draft } from './parts'
import { useMessaging, type Actions, type Messaging } from './store'

/** A task's discussion (Spec 8): the thread in its project's channel that begins with it. */
function discussionOf(messaging: Messaging, project: string, task: string) {
  const conversation = messaging.conversations.find((each) => each.id === project)
  const root = conversation?.messages.find((message) => message.task === task && !message.thread)
  const replies = conversation && root ? repliesTo(conversation, root.id) : []
  return {
    conversation,
    root,
    replies,
    count: root ? 1 + replies.length : 0,
    unread:
      conversation && root
        ? unreadReplies(conversation, root.id, messaging.seen, messaging.me.id)
        : 0,
  }
}

/**
 * On a task's page, for the project's members: its discussion behind "Discussion (n)", so
 * that the page stays clean (Spec 8): a blue bar, as a page's second action is. Opened, it is
 * the thread as the channel has it, with the box to answer, which can also send to the channel
 * (Spec 7); a task without one gets its first message here, which appears in the channel headed
 * by the task's name.
 */
export function Discussion({ view, project, task }: { view: View; project: string; task: string }) {
  const messaging = useMessaging(view)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  // What the member had read when they opened it: the "New" line stands there.
  const [newSince, setNewSince] = useState<string>()
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [])
  const { conversation, root, replies, count, unread } = discussionOf(messaging, project, task)
  if (!conversation) return null

  const actions: Actions = {
    ...messaging,
    remove(message) {
      messaging.remove(message)
      setToast('Message deleted.')
    },
    go: (page) => router.push(at(view.state, page)),
    href: (page) => BASE_PATH + at(view.state, page),
    back: () => {},
    link: (page) => at(view.state, page),
  }
  // A thread has an address of its own unless it began since the page was loaded.
  const hasPage = view.conversations.some((each) =>
    each.messages.some((message) => message.id === root?.id),
  )
  const send = (draft: Draft) =>
    messaging.send(
      conversation as Conversation,
      draft.text,
      root
        ? { thread: root.id, alsoInChannel: draft.alsoInChannel, file: draft.file }
        : { task, file: draft.file },
    )

  return (
    <section className="mt-8 rounded-box border border-blue bg-paper" data-testid="discussion">
      <button
        type="button"
        onClick={() => {
          if (!open && root) {
            setNewSince(messaging.seen[root.id])
            messaging.read([root.id])
          }
          setOpen(!open)
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-3 text-left text-[17px] font-bold text-blue"
        aria-expanded={open}
        data-testid="discussion-toggle"
      >
        <Icon name="message" className="text-lg" />
        Discussion ({count}){unread > 0 && <span className="text-sm text-red">{unread} new</span>}
        <Icon name="down" className={`ml-auto ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-line pt-1">
          {root && (
            <MessageRun
              messages={[root, ...replies]}
              newSince={newSince}
              me={messaging.me.id}
              render={(message, follows) => (
                <MessageItem
                  message={message}
                  conversation={conversation}
                  me={messaging.me}
                  actions={actions}
                  follows={follows}
                  inThread
                  onTask
                />
              )}
            />
          )}
          <div className="mt-2">
            <Composer
              conversation={conversation}
              me={messaging.me}
              placeholder={root ? 'Reply' : 'Write about this task'}
              alsoTo={root ? conversation.name : undefined}
              send={send}
            />
          </div>
          {root && (
            <p className="px-4 pb-3.5 text-[15px]">
              <Link
                href={at(
                  view.state,
                  messagesPage(conversation.page, hasPage ? root.id : undefined),
                )}
                className={textLink}
                data-testid="open-thread"
              >
                Open in channel
              </Link>
            </p>
          )}
        </div>
      )}
      {toast && <Toast text={toast} done={hideToast} />}
    </section>
  )
}

/** In a list of tasks (Spec 15): how many messages a task's discussion has, and how many are new. */
export function TaskCount({ view, project, task }: { view: View; project: string; task: string }) {
  const { count, unread } = discussionOf(useMessaging(view), project, task)
  if (!count) return null
  return (
    <span
      className="flex flex-none flex-col items-end pt-[3px] text-sm font-bold"
      title="Discussion"
      data-testid="task-count"
    >
      <span className="flex items-center gap-1.5">
        <Icon name="message" className="text-blue" /> {count}
      </span>
      {unread > 0 && <span className="text-[13px] text-red">{unread} new</span>}
    </span>
  )
}
