'use client'

import Link from 'next/link'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { button, Stamp, textLink } from '@/components/ui'
import { clockLabel, dayLabel, firstNameOf, initialsOf, webLink, weekdayLabel } from '@/lib/format'
import { BASE_PATH, dmPage, groupPage, messagesPage, personPage, taskPage } from '@/lib/links'
import {
  FEEDBACK,
  FEEDBACK_KINDS,
  GROUPS,
  mentionsIn,
  PEOPLE,
  QUICK_REACTIONS,
  RALLY_TASKS,
  type Attachment,
  type Conversation,
  type Message,
  type Person,
  type PersonId,
  type Task,
} from '@/world'
import { Icon, type IconName } from '../icon'
import { EmojiPicker } from './emoji-picker'
import type { Actions } from './store'

// The pieces of Messages: a person's circle, a message with its actions, the box to write in.

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full border border-line bg-paper font-extrabold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  )
}

/** A team's or a project's round mark, in blue. */
export function GroupMark({ kind, size = 36 }: { kind: 'team' | 'project'; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-blue-tint text-blue"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
      aria-hidden="true"
    >
      <Icon name={kind === 'team' ? 'users' : 'flag'} />
    </span>
  )
}

/** "2 new", as a blue pill: beside a thread under Threads. */
export function NewPill({ count }: { count: number }) {
  return count > 0 ? (
    <span
      className="inline-flex flex-none gap-[0.3em] rounded-full bg-blue px-2 text-xs leading-5 font-extrabold text-paper"
      data-testid="new-pill"
    >
      <span>{count}</span>
      <span>new</span>
    </span>
  ) : null
}

/** A link within Messages: a real address, opened without loading a page. */
export function Go({
  page,
  actions,
  className,
  label,
  testId,
  children,
}: {
  page: string
  actions: Actions
  className?: string
  label?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <a
      href={actions.href(page)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        actions.go(page)
      }}
      className={className}
      aria-label={label}
      title={label}
      data-testid={testId}
    >
      {children}
    </a>
  )
}

/** A link to a page around Messages: a person, a team, a project, a task. */
export function PageLink({
  page,
  actions,
  className = '',
  children,
}: {
  page: string
  actions: Actions
  className?: string
  children: ReactNode
}) {
  return (
    <Link href={actions.link(page)} className={`${className} hover:underline`}>
      {children}
    </Link>
  )
}

/** The phone's way back, at the left of a pane's head. */
export function BackButton({ to, actions }: { to: string; actions: Actions }) {
  return (
    <a
      href={actions.href(to)}
      onClick={(event) => {
        event.preventDefault()
        actions.back(to)
      }}
      className="-ml-2 grid size-10 flex-none place-items-center rounded-full text-xl hover:bg-paper-2 lg:hidden"
      aria-label="Back"
      data-testid="back"
    >
      <Icon name="left" />
    </a>
  )
}

/** A pane's head: one row, below which the pane scrolls. */
export function PaneHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-none items-center gap-3 border-b border-line bg-paper px-4 py-2.5 sm:px-5">
      {children}
    </div>
  )
}

const MENTION = 'rounded-[4px] bg-blue-tint px-1 font-semibold text-blue'

/** A message's text: its lines, its links (which open nothing), its @mentions and `@channel`. */
export function RichText({ text, members }: { text: string; members: Person[] }) {
  const parts = text.split(/(https?:\/\/\S+|@channel\b|@\p{L}+(?: \p{Lu}\p{L}+)?)/u)
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part, index) => {
        if (/^https?:\/\//.test(part)) {
          const link = webLink(part)
          return (
            <span key={index} className={`${textLink} cursor-pointer`} title={part}>
              {link ? link.text.replace(/^(docs\.google\.com)\/.*/, '$1/…') : part}
            </span>
          )
        }
        if (part === '@channel') {
          return (
            <span key={index} className={MENTION} data-testid="at-channel">
              @channel
            </span>
          )
        }
        if (part.startsWith('@')) {
          const [first, last] = part.slice(1).split(' ')
          const [who] = mentionsIn(`@${first}`, members)
          if (who) {
            const full = PEOPLE[who].name
            const rest = last && full.endsWith(last) ? '' : last ? ` ${last}` : ''
            return (
              <span key={index}>
                <span className={MENTION}>
                  @{last && full.endsWith(last) ? full : firstNameOf(full)}
                </span>
                {rest}
              </span>
            )
          }
        }
        return <span key={index}>{part}</span>
      })}
    </p>
  )
}

/** What the hub wrote itself (Spec 11): someone joined, a task was done, a task is overdue. */
export function HubLine({
  message,
  conversation,
  me,
  actions,
}: {
  message: Message
  conversation: Conversation
  me: Person
  actions: Actions
}) {
  const note = message.hub!
  const who = PEOPLE[note.who]
  const task = 'task' in note ? RALLY_TASKS.find((each) => each.slug === note.task)! : null
  const taskLink = task && (
    <PageLink page={taskPage(conversation.id, task.slug)} actions={actions} className="font-bold">
      {task.title}
    </PageLink>
  )
  const [icon, line]: [IconName, ReactNode] =
    note.kind === 'joined'
      ? [
          'join',
          <>
            <PageLink page={personPage(note.who, me.id)} actions={actions} className="font-bold">
              {who.name}
            </PageLink>{' '}
            joined from {who.town}.
          </>,
        ]
      : note.kind === 'done'
        ? [
            'check',
            <>
              {who.name} marked {taskLink} done.
            </>,
          ]
        : [
            'clock',
            <>
              Due {dayLabel(task!.due!)} and still open.{' '}
              <span className={MENTION}>@{who.name}</span> has it.
            </>,
          ]
  return (
    <div
      className="flex items-start gap-3 px-4 py-2 text-[15px] text-muted sm:px-5"
      data-testid={`hub-${note.kind}`}
    >
      <span className="grid w-9 flex-none place-items-center pt-0.5 text-lg text-ink">
        <Icon name={icon} />
      </span>
      <p className="min-w-0">
        {line} <span className="ml-1 text-[13px] whitespace-nowrap">{clockLabel(message.at)}</span>
      </p>
    </div>
  )
}

/**
 * What a DM's first message is about, as a card above it: the team or project asked about from
 * "Ask a question" (Spec 14), or the feedback an admin answers with "Reply in a DM" (Spec 18).
 */
export function AboutCard({ about, actions }: { about: string; actions: Actions }) {
  const group = GROUPS.find((each) => each.slug === about)
  if (group) {
    return (
      <div
        className="my-1.5 flex max-w-[420px] items-center gap-3 panel px-3.5 py-3 text-left"
        data-testid="question-card"
      >
        <GroupMark kind={group.kind} size={34} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-muted">Question about</p>
          <PageLink page={groupPage(group)} actions={actions} className="font-extrabold">
            {group.name}
          </PageLink>
        </div>
      </div>
    )
  }
  const feedback = FEEDBACK.find((each) => each.id === about)
  if (!feedback) return null
  return (
    <div className="my-1.5 max-w-[420px] panel px-3.5 py-3 text-left" data-testid="feedback-card">
      <p className="text-[13px] font-bold text-muted">
        Feedback · {FEEDBACK_KINDS[feedback.kind]} · {weekdayLabel(feedback.at)}
      </p>
      <p className="mt-1.5 line-clamp-4 border-l-4 border-line pl-3 text-[15px] whitespace-pre-line">
        {feedback.text}
      </p>
    </div>
  )
}

/** A file or an image attached to a message (Spec 10). Neither opens: nothing is stored. */
function AttachmentView({ file }: { file: Attachment }) {
  if (file.image) {
    const src = file.image.startsWith('blob:') ? file.image : `${BASE_PATH}/${file.image}`
    return (
      // A static site serves its images as they are: next/image has nothing to do here.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={file.name}
        className="mt-1.5 block aspect-[4/3] w-[240px] max-w-full rounded-control border border-line bg-paper-2 object-cover sm:w-[300px]"
        data-testid="attachment-image"
      />
    )
  }
  const kind = file.name.split('.').pop()?.toUpperCase() ?? 'File'
  return (
    <span
      className="mt-1.5 flex w-fit max-w-full items-center gap-3 panel py-2 pr-4 pl-2"
      data-testid="attachment-file"
    >
      <span className="grid size-10 flex-none place-items-center rounded-control bg-paper-2 text-xl">
        <Icon name="file" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-bold">{file.name}</span>
        <span className="block text-[13px] text-muted">
          {kind} · {file.size}
        </span>
      </span>
    </span>
  )
}

/**
 * Where a popup opens beside the button that opens it: below the button, or above it in the
 * window's lower half; aligned with its right edge, or its left one in the window's left half.
 * `sheet`: on a phone, along the window's foot instead.
 */
function placeBy(element: Element, sheet = false): CSSProperties {
  if (sheet && window.innerWidth < 640) return { left: 8, right: 8, bottom: 8 }
  const box = element.getBoundingClientRect()
  const side =
    box.left + box.width / 2 < window.innerWidth / 2
      ? { left: Math.max(8, box.left) }
      : { right: Math.max(8, window.innerWidth - box.right) }
  return box.bottom > window.innerHeight / 2
    ? { ...side, bottom: window.innerHeight - box.top + 4 }
    : { ...side, top: box.bottom + 4 }
}

/** A tool on a message: an icon button, framed in the laptop's bar of actions. */
const TOOL =
  'grid size-8 cursor-pointer place-items-center rounded-[6px] text-lg hover:bg-paper-2 pointer-coarse:text-muted'

/**
 * One message: its author and time (left out when it follows the same author's), its text, its
 * attachment and reactions, and, in a channel, its thread's replies. Its actions (Spec 7): in a
 * channel "Reply", which opens its thread, beside "Add a reaction" and the menu, as Slack has
 * them: on a laptop in a bar on the message's corner while the pointer is on it, on a phone
 * always, at the end of its first line (no reaction button there: the menu has them). The menu
 * holds the reactions, Edit and Delete for its author, Delete for whoever manages the channel,
 * and "Message" its author (Spec 16). A reply also sent to the channel (Spec 7) names its
 * thread there, and says so in the thread; the first message of a task's discussion is headed
 * by the task (Spec 8), but on the task's own page (`onTask`).
 */
export function MessageItem({
  message,
  conversation,
  me,
  actions,
  follows = false,
  replies,
  inThread = false,
  onTask = false,
}: {
  message: Message
  conversation: Conversation
  me: Person
  actions: Actions
  follows?: boolean
  replies?: { count: number; unread: number; last: Message; who: PersonId[] }
  inThread?: boolean
  onTask?: boolean
}) {
  const [popup, setPopup] = useState<{ kind: 'menu' | 'picker'; at: CSSProperties } | null>(null)
  const [editing, setEditing] = useState(false)
  if (message.hub)
    return <HubLine message={message} conversation={conversation} me={me} actions={actions} />
  const author = PEOPLE[message.by as PersonId]
  const mine = message.by === me.id
  const channel = conversation.kind !== 'dm'
  const task =
    message.task && !onTask ? RALLY_TASKS.find((each) => each.slug === message.task)! : null
  const threadPage = messagesPage(conversation.page, message.thread ?? message.id)
  const root = message.thread
    ? conversation.messages.find((each) => each.id === message.thread)
    : undefined
  const rootTask = RALLY_TASKS.find((each) => each.slug === root?.task)
  const reactions = Object.entries(message.reactions ?? {}).filter(([, who]) => who.length > 0)
  const open = (kind: 'menu' | 'picker') => (event: MouseEvent<HTMLElement>) =>
    setPopup({ kind, at: placeBy(event.currentTarget, kind === 'picker') })
  const close = () => setPopup(null)

  const toolbar = (
    <div
      className={`flex items-center gap-0.5 pointer-coarse:float-right pointer-coarse:-mt-1 pointer-coarse:-mr-2 pointer-coarse:-mb-2 pointer-coarse:ml-2 pointer-fine:absolute pointer-fine:top-1 pointer-fine:right-3 pointer-fine:z-10 pointer-fine:rounded-control pointer-fine:border pointer-fine:border-line pointer-fine:bg-paper pointer-fine:p-0.5 pointer-fine:shadow-sm ${popup ? '' : 'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100'}`}
      data-testid="message-actions"
    >
      <button
        type="button"
        onClick={open('picker')}
        className={`${TOOL} pointer-coarse:hidden`}
        aria-label="Add a reaction"
        title="Add a reaction"
        data-testid="add-reaction"
      >
        <Icon name="smilePlus" />
      </button>
      {channel && !inThread && (
        <Go
          page={threadPage}
          actions={actions}
          className="flex h-8 items-center gap-1.5 rounded-[6px] px-2 text-[14px] font-bold hover:bg-paper-2 pointer-coarse:font-semibold pointer-coarse:text-muted"
          testId="reply"
        >
          <Icon name="threads" className="text-blue pointer-coarse:hidden" /> Reply
        </Go>
      )}
      <button
        type="button"
        onClick={open('menu')}
        className={TOOL}
        aria-label="More"
        title="More"
        data-testid="message-menu"
      >
        <Icon name="more" />
      </button>
    </div>
  )

  return (
    <div
      className={`group relative flex gap-3 px-4 hover:bg-paper-2/60 sm:px-5 ${follows ? 'py-0.5' : 'pt-2.5 pb-1'}`}
      data-testid="message"
    >
      <div className="w-9 flex-none">
        {!follows && (
          <PageLink page={personPage(message.by, me.id)} actions={actions}>
            <Avatar name={author.name} />
          </PageLink>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {toolbar}
        {!follows && (
          <p className="flex flex-wrap items-baseline gap-x-2">
            <PageLink
              page={personPage(message.by, me.id)}
              actions={actions}
              className="font-extrabold"
            >
              {author.name}
            </PageLink>
            <span className="text-[13px] text-muted">{clockLabel(message.at)}</span>
          </p>
        )}
        {channel && !inThread && root && (
          <Go
            page={threadPage}
            actions={actions}
            className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-[13px] text-muted hover:text-ink"
            testId="replied-to"
          >
            <span className="flex-none">replied to a thread:</span>
            <span className="truncate font-semibold text-ink hover:underline">
              {rootTask ? rootTask.title : root.text}
            </span>
          </Go>
        )}
        {task && (
          <p className="mt-1 mb-1 text-[15px]" data-testid="task-head">
            <span className="relative -top-px mr-2">
              <Stamp tone="blue">Task</Stamp>
            </span>
            <PageLink
              page={taskPage(conversation.id, task.slug)}
              actions={actions}
              className="font-extrabold"
            >
              {task.title}
            </PageLink>
          </p>
        )}
        {message.card && <AboutCard about={message.card} actions={actions} />}
        {editing ? (
          <EditBox
            text={message.text}
            done={(text) => {
              if (text !== null) actions.edit(message, text)
              setEditing(false)
            }}
          />
        ) : (
          message.text && (
            <div>
              <RichText text={message.text} members={conversation.members} />
              {message.edited && <span className="text-[13px] text-muted"> (edited)</span>}
            </div>
          )
        )}
        {message.file && <AttachmentView file={message.file} />}
        {inThread && message.alsoInChannel && (
          <p className="mt-0.5 text-[13px] text-muted" data-testid="also-sent">
            Also sent to the channel
          </p>
        )}
        {reactions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {reactions.map(([reaction, who]) => (
              <button
                key={reaction}
                type="button"
                onClick={() => actions.react(message, reaction)}
                className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2 text-[13px] font-bold ${
                  who.includes(me.id)
                    ? 'border-blue bg-blue-tint text-blue'
                    : 'border-line bg-paper hover:border-line-strong'
                }`}
                title={who.map((id) => PEOPLE[id].name).join(', ')}
                data-testid="reaction"
              >
                <span className="text-[15px]">{reaction}</span> {who.length}
              </button>
            ))}
          </div>
        )}
        {channel && !inThread && replies && replies.count > 0 && (
          <Go
            page={threadPage}
            actions={actions}
            className="mt-1.5 -ml-1.5 flex w-fit max-w-full items-center gap-2 rounded-control px-1.5 py-1 text-sm hover:bg-paper hover:ring-1 hover:ring-line"
            testId="replies"
          >
            <span className="flex -space-x-1.5">
              {replies.who.slice(0, 3).map((id) => (
                <Avatar key={id} name={PEOPLE[id].name} size={22} />
              ))}
            </span>
            <span className="font-bold text-blue">
              {replies.count} {replies.count === 1 ? 'reply' : 'replies'}
            </span>
            {replies.unread > 0 ? (
              <span className="font-bold text-red">{replies.unread} new</span>
            ) : (
              <span className="truncate text-muted">
                Last: {firstNameOf(PEOPLE[replies.last.by as PersonId]?.name ?? 'PFP')}
              </span>
            )}
          </Go>
        )}
      </div>
      {popup?.kind === 'menu' && (
        <Popup at={popup.at} close={close}>
          <div className="flex justify-between gap-0.5 border-b border-line px-2 pb-2">
            {QUICK_REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                onClick={() => {
                  actions.react(message, reaction)
                  close()
                }}
                className="grid size-9 cursor-pointer place-items-center rounded-control text-xl hover:bg-paper-2"
                aria-label={`React ${reaction}`}
              >
                {reaction}
              </button>
            ))}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setPopup({ kind: 'picker', at: placeBy(event.currentTarget, true) })
              }}
              className="grid size-9 cursor-pointer place-items-center rounded-control text-xl text-muted hover:bg-paper-2"
              aria-label="More reactions"
              title="More reactions"
              data-testid="more-reactions"
            >
              <Icon name="smilePlus" />
            </button>
          </div>
          {mine && (
            <MenuItem icon="pencil" onClick={() => setEditing(true)}>
              Edit
            </MenuItem>
          )}
          {(mine || (channel && conversation.manages)) && (
            <MenuItem icon="trash" onClick={() => actions.remove(message)} danger>
              Delete
            </MenuItem>
          )}
          {!mine && channel && (
            <MenuItem icon="message" onClick={() => actions.go(dmPage(message.by))}>
              Message {firstNameOf(author.name)}
            </MenuItem>
          )}
        </Popup>
      )}
      {popup?.kind === 'picker' && (
        <EmojiPicker
          at={popup.at}
          close={close}
          pick={(emoji) => {
            actions.react(message, emoji)
            close()
          }}
        />
      )}
    </div>
  )
}

/** A menu that opens over the page at `at` and closes on a click anywhere. */
function Popup({
  at,
  close,
  testId = 'menu',
  children,
}: {
  at: CSSProperties
  close: () => void
  testId?: string
  children: ReactNode
}) {
  return (
    <>
      <div className="fixed inset-0 z-20" onClick={close} aria-hidden="true" />
      <div
        className="fixed z-30 w-[300px] max-w-[calc(100vw-16px)] panel py-2 shadow-xl"
        style={at}
        onClick={close}
        role="menu"
        data-testid={testId}
      >
        {children}
      </div>
    </>
  )
}

function MenuItem({
  icon,
  onClick,
  danger = false,
  testId,
  children,
}: {
  icon: IconName
  onClick: () => void
  danger?: boolean
  testId?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold hover:bg-paper-2 ${danger ? 'text-red' : ''}`}
      data-testid={testId}
    >
      <Icon name={icon} className={danger ? '' : 'text-blue'} /> {children}
    </button>
  )
}

function EditBox({ text, done }: { text: string; done: (text: string | null) => void }) {
  const [value, setValue] = useState(text)
  return (
    <div className="mt-1 flex flex-col gap-2">
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        rows={3}
        className="input-box w-full resize-none px-3 py-2"
        autoFocus
      />
      <div className="flex gap-3">
        <button type="button" className={button.tool} onClick={() => done(value.trim() || null)}>
          Save
        </button>
        <button
          type="button"
          className="cursor-pointer text-[15px] font-semibold underline"
          onClick={() => done(null)}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/** What the box to write in sends: its text, and what was picked with it. */
export type Draft = { text: string; file?: Attachment; task?: string; alsoInChannel?: true }

/** "84 KB", "1.2 MB". */
function sizeOf(bytes: number): string {
  return bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`
}

/**
 * The box to write in: Enter sends on a keyboard, Shift+Enter starts a new line; an @ offers
 * the conversation's members and, in a channel, `@channel` (Spec 10). Its "+" attaches a file
 * or an image (Spec 10) and, in a project's channel, links the message to one of its `tasks`
 * (Spec 8). In a thread of a channel, `alsoTo` names the channel the reply can also be sent to
 * (Spec 7).
 */
export function Composer({
  conversation,
  me,
  placeholder,
  send,
  tasks = [],
  alsoTo,
}: {
  conversation: Conversation
  me: Person
  placeholder: string
  send: (draft: Draft) => void
  tasks?: Task[]
  alsoTo?: string
}) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<Attachment | null>(null)
  const [task, setTask] = useState<Task | null>(null)
  const [also, setAlso] = useState(false)
  const [menu, setMenu] = useState<{ at: CSSProperties; tasks: boolean } | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const channel = conversation.kind !== 'dm'
  const typed = /(?:^|\s)@(\p{L}*)$/u.exec(text)
  const offered: (Person | 'channel')[] = typed
    ? [
        ...(channel && 'channel'.startsWith(typed[1].toLowerCase()) ? ['channel' as const] : []),
        ...conversation.members.filter(
          (member) =>
            member.id !== me.id && member.name.toLowerCase().startsWith(typed[1].toLowerCase()),
        ),
      ]
    : []
  useEffect(() => {
    const element = box.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }, [text])
  const submit = () => {
    if (!text.trim() && !file) return
    send({
      text: text.trim(),
      file: file ?? undefined,
      task: task?.slug,
      alsoInChannel: also ? true : undefined,
    })
    setText('')
    setFile(null)
    setTask(null)
    setAlso(false)
  }
  const mention = (who: Person | 'channel') => {
    const name = who === 'channel' ? 'channel' : firstNameOf(who.name)
    setText(text.replace(/@\p{L}*$/u, `@${name} `))
    box.current?.focus()
  }
  const chip =
    'inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-tag border border-line bg-paper-2 py-1 pr-1 pl-2 text-[14px] font-semibold'
  const remove = (label: string, clear: () => void) => (
    <button
      type="button"
      onClick={clear}
      className="grid size-6 flex-none cursor-pointer place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
      aria-label={label}
    >
      <Icon name="close" />
    </button>
  )
  return (
    <div
      className="relative flex-none border-t border-line bg-paper px-3 pt-3 pb-3 sm:px-4"
      data-testid="composer"
    >
      {offered.length > 0 && (
        <ul className="absolute right-3 bottom-full left-3 z-10 mb-1 max-h-56 overflow-y-auto panel py-1.5 shadow-lg sm:right-auto sm:w-72">
          {offered.map((who) => (
            <li key={who === 'channel' ? who : who.id}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => mention(who)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left hover:bg-paper-2"
              >
                {who === 'channel' ? (
                  <>
                    <span className="grid size-[26px] flex-none place-items-center rounded-full bg-blue-tint text-[13px] font-extrabold text-blue">
                      @
                    </span>
                    <span className="font-semibold">channel</span>
                    <span className="text-[14px] text-muted">
                      all {conversation.group?.count ?? conversation.members.length} members
                    </span>
                  </>
                ) : (
                  <>
                    <Avatar name={who.name} size={26} />
                    <span className="font-semibold">{who.name}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-control border border-line-strong bg-paper p-1.5 focus-within:border-blue">
        {(task || file) && (
          <div className="flex flex-wrap gap-1.5 px-1 pt-0.5 pb-1.5" data-testid="composer-picked">
            {task && (
              <span className={chip} data-testid="linked-task">
                <Icon name="task" className="text-blue" />
                <span className="truncate">{task.title}</span>
                {remove('Unlink the task', () => setTask(null))}
              </span>
            )}
            {file && (
              <span className={chip} data-testid="attached">
                <Icon name="paperclip" className="text-blue" />
                <span className="truncate">{file.name}</span>
                {remove('Remove the file', () => setFile(null))}
              </span>
            )}
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={(event) => setMenu({ at: placeBy(event.currentTarget), tasks: false })}
            className="grid size-9 flex-none cursor-pointer place-items-center rounded-full text-xl text-muted hover:bg-paper-2 hover:text-ink"
            aria-label="Attach or link"
            title="Attach or link"
            data-testid="composer-plus"
          >
            <Icon name="plus" />
          </button>
          <textarea
            ref={box}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              const keyboard = window.matchMedia('(pointer: fine)').matches
              if (event.key === 'Enter' && !event.shiftKey && keyboard) {
                event.preventDefault()
                if (offered.length > 0) mention(offered[0])
                else submit()
              }
            }}
            rows={1}
            placeholder={placeholder}
            className="min-h-9 min-w-0 flex-1 resize-none bg-transparent py-1.5 leading-snug outline-none placeholder:text-muted focus-visible:outline-none!"
            aria-label={placeholder}
            data-testid="composer-text"
          />
          <button
            type="button"
            onClick={submit}
            className={`${button.primary} min-h-9 px-3 py-1.5`}
            aria-label="Send"
            data-testid="send"
          >
            <Icon name="send" />
          </button>
        </div>
      </div>
      {alsoTo && (
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[14px] text-muted">
          <input
            type="checkbox"
            checked={also}
            onChange={(event) => setAlso(event.target.checked)}
            className="size-4 flex-none accent-[var(--color-blue)]"
            data-testid="also-send"
          />
          <span className="truncate">
            Also send to <span className="font-semibold text-ink">{alsoTo}</span>
          </span>
        </label>
      )}
      <input
        ref={picker}
        type="file"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0]
          if (picked) {
            setFile({
              name: picked.name,
              size: sizeOf(picked.size),
              image: picked.type.startsWith('image/') ? URL.createObjectURL(picked) : undefined,
            })
          }
          event.target.value = ''
        }}
        data-testid="file-input"
      />
      {menu && (
        <Popup at={menu.at} close={() => setMenu(null)} testId="composer-menu">
          {menu.tasks ? (
            <>
              <p className="px-4 pt-1 pb-2 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
                Link to a task
              </p>
              <ul className="max-h-[min(360px,50dvh)] overflow-y-auto">
                {tasks.map((each) => (
                  <li key={each.slug}>
                    <button
                      type="button"
                      onClick={() => setTask(each)}
                      className="flex w-full cursor-pointer flex-col px-4 py-2 text-left hover:bg-paper-2"
                      data-testid="task-option"
                    >
                      <span className={`font-semibold ${each.done ? 'text-muted' : ''}`}>
                        {each.title}
                      </span>
                      <span className="text-[13px] text-muted">
                        {each.who ? PEOPLE[each.who].name : 'Open'}
                        {each.done ? ' · Done' : each.due ? ` · Due ${dayLabel(each.due)}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <MenuItem icon="paperclip" onClick={() => picker.current?.click()} testId="attach">
                Attach a file
              </MenuItem>
              {tasks.length > 0 && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={(event) => {
                    event.stopPropagation()
                    setMenu({ ...menu, tasks: true })
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold hover:bg-paper-2"
                  data-testid="link-task"
                >
                  <Icon name="task" className="text-blue" /> Link to a task
                  <Icon name="right" className="ml-auto text-muted" />
                </button>
              )}
            </>
          )}
        </Popup>
      )}
    </div>
  )
}

/** A short line at the foot of the window that goes away by itself: "Message deleted." */
export function Toast({ text, done }: { text: string; done: () => void }) {
  useEffect(() => {
    const timer = setTimeout(done, 2600)
    return () => clearTimeout(timer)
  }, [text, done])
  return (
    <p
      className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-control bg-ink px-4 py-2.5 text-[15px] font-bold whitespace-nowrap text-paper shadow-lg"
      role="status"
      data-testid="toast"
    >
      {text}
    </p>
  )
}
