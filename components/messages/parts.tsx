'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { button, Stamp, textLink } from '@/components/ui'
import { clockLabel, dayLabel, firstNameOf, initialsOf, webLink } from '@/lib/format'
import { dmPage, groupPage, personPage, taskPage } from '@/lib/links'
import {
  GROUPS,
  mentionsIn,
  PEOPLE,
  REACTIONS,
  RALLY_TASKS,
  type Conversation,
  type Message,
  type Person,
  type PersonId,
} from '@/world'
import { Icon, type IconName } from '../icon'
import type { Actions } from './store'

// The pieces of Messages: a person's circle, a message with its menu, the box to write in.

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

/** "2 new", as a blue pill: beside a thread under Threads and a channel on its group's page. */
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

/** A message's text: its lines, its links (which open nothing) and its @mentions. */
export function RichText({ text, members }: { text: string; members: Person[] }) {
  const parts = text.split(/(https?:\/\/\S+|@\p{L}+(?: \p{Lu}\p{L}+)?)/u)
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
        if (part.startsWith('@')) {
          const [first, last] = part.slice(1).split(' ')
          const [who] = mentionsIn(`@${first}`, members)
          if (who) {
            const full = PEOPLE[who].name
            const rest = last && full.endsWith(last) ? '' : last ? ` ${last}` : ''
            return (
              <span key={index}>
                <span className="rounded-[4px] bg-blue-tint px-1 font-semibold text-blue">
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

/** What the hub wrote itself (Spec 10): someone joined, a task was done, a task is overdue. */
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
              <span className="rounded-[4px] bg-blue-tint px-1 font-semibold text-blue">
                @{who.name}
              </span>{' '}
              has it.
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

/** The card a question from "Ask a question" starts with (Spec 15): the team or project. */
export function QuestionCard({ slug, actions }: { slug: string; actions: Actions }) {
  const group = GROUPS.find((each) => each.slug === slug)!
  return (
    <div
      className="my-1.5 flex max-w-[420px] items-center gap-3 panel px-3.5 py-3"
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

/**
 * One message: its author and time (left out when it follows the same author's), its text,
 * its reactions, and, in a channel, its thread's replies. Its menu holds the reactions,
 * "Reply in thread", Edit and Delete for its author, Delete for whoever manages the channel,
 * "Message" its author (Spec 17) and Report (Spec 9, 14). An announcement stands out (Spec
 * 11); the first message of a task's discussion is headed by the task (Spec 7), but on the
 * task's own page (`onTask`).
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
  // Where the menu opens: below its button, or above it in the window's lower half.
  const [menu, setMenu] = useState<CSSProperties | null>(null)
  const [editing, setEditing] = useState(false)
  if (message.hub)
    return <HubLine message={message} conversation={conversation} me={me} actions={actions} />
  const author = PEOPLE[message.by as PersonId]
  const mine = message.by === me.id
  const channel = conversation.kind !== 'dm'
  const task =
    message.task && !onTask ? RALLY_TASKS.find((each) => each.slug === message.task)! : null
  const threadPage = `${conversation.page}/${message.id}`
  const reactions = Object.entries(message.reactions ?? {}).filter(([, who]) => who.length > 0)
  const body = (
    <>
      {message.card && <QuestionCard slug={message.card} actions={actions} />}
      {editing ? (
        <EditBox
          text={message.text}
          done={(text) => {
            if (text !== null) actions.edit(message, text)
            setEditing(false)
          }}
        />
      ) : (
        <div className={message.announcement ? 'text-[17px] leading-[1.45]' : ''}>
          <RichText text={message.text} members={conversation.members} />
          {message.edited && <span className="text-[13px] text-muted"> (edited)</span>}
        </div>
      )}
    </>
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
      <div className="min-w-0 flex-1 pr-7">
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
        {message.announcement ? (
          <div
            className="mt-1.5 rounded-box border border-line bg-blue-tint px-4 py-3"
            data-testid="announcement"
          >
            <p className="mb-1.5 flex items-center gap-2">
              <Stamp>Announcement</Stamp>
            </p>
            {body}
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted">
              <Icon name="mail" /> Emailed to all{' '}
              {conversation.group?.count ?? conversation.members.length} members
            </p>
          </div>
        ) : (
          body
        )}
        {reactions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {reactions.map(([reaction, who]) => (
              <button
                key={reaction}
                type="button"
                onClick={() => actions.react(message, reaction as (typeof REACTIONS)[number])}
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
        {channel &&
          !inThread &&
          !replies &&
          conversation.announcementsOnly &&
          !conversation.manages && (
            // Where only managers post, a thread is the one place to answer (Spec 12).
            <Go
              page={`messages/${threadPage}`}
              actions={actions}
              className="mt-1.5 -ml-1.5 flex w-fit items-center gap-2 rounded-control px-1.5 py-1 text-sm font-bold text-blue hover:bg-paper hover:ring-1 hover:ring-line"
              testId="reply"
            >
              <Icon name="threads" /> Reply in thread
            </Go>
          )}
        {channel && !inThread && replies && replies.count > 0 && (
          <Go
            page={`messages/${threadPage}`}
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
      <button
        type="button"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const right = window.innerWidth - box.right
          setMenu(
            box.bottom > window.innerHeight / 2
              ? { right, bottom: window.innerHeight - box.top + 4 }
              : { right, top: box.bottom + 4 },
          )
        }}
        className="absolute top-1.5 right-3 grid size-8 cursor-pointer place-items-center rounded-control border border-line bg-paper text-lg opacity-0 group-hover:opacity-100 focus:opacity-100 pointer-coarse:border-transparent pointer-coarse:bg-transparent pointer-coarse:text-muted pointer-coarse:opacity-100"
        aria-label="Message menu"
        data-testid="message-menu"
      >
        <Icon name="more" />
      </button>
      {menu && (
        <Menu at={menu} close={() => setMenu(null)}>
          <div className="flex justify-between gap-1 border-b border-line px-2 pb-2">
            {REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                onClick={() => {
                  actions.react(message, reaction)
                  setMenu(null)
                }}
                className="grid size-9 cursor-pointer place-items-center rounded-control text-xl hover:bg-paper-2"
                aria-label={`React ${reaction}`}
              >
                {reaction}
              </button>
            ))}
          </div>
          {channel && !inThread && !message.thread && (
            <MenuItem icon="threads" onClick={() => actions.go(`messages/${threadPage}`)}>
              Reply in thread
            </MenuItem>
          )}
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
          {!mine && (
            <MenuItem icon="flag" onClick={actions.report}>
              Report
            </MenuItem>
          )}
        </Menu>
      )}
    </div>
  )
}

function Menu({
  at,
  close,
  children,
}: {
  at: CSSProperties
  close: () => void
  children: ReactNode
}) {
  return (
    <>
      <div className="fixed inset-0 z-20" onClick={close} aria-hidden="true" />
      <div
        className="fixed z-30 w-[300px] max-w-[calc(100vw-32px)] panel py-2 shadow-xl"
        style={at}
        onClick={close}
        role="menu"
        data-testid="menu"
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
  children,
}: {
  icon: IconName
  onClick: () => void
  danger?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] font-semibold hover:bg-paper-2 ${danger ? 'text-red' : ''}`}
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

/**
 * The box to write in: Enter sends on a keyboard, Shift+Enter starts a new line; an @ offers
 * the conversation's members. Whoever manages a channel may mark the message an announcement
 * (Spec 11); in a channel that takes announcements only, all they post is one.
 */
export function Composer({
  conversation,
  me,
  placeholder,
  send,
  announce = false,
}: {
  conversation: Conversation
  me: Person
  placeholder: string
  send: (text: string, announcement: boolean) => void
  announce?: boolean
}) {
  const [text, setText] = useState('')
  const [announcement, setAnnouncement] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const typed = /(?:^|\s)@(\p{L}*)$/u.exec(text)
  const offered = typed
    ? conversation.members.filter(
        (member) =>
          member.id !== me.id && member.name.toLowerCase().startsWith(typed[1].toLowerCase()),
      )
    : []
  useEffect(() => {
    const element = box.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }, [text])
  const submit = () => {
    if (!text.trim()) return
    send(text.trim(), announcement)
    setText('')
    setAnnouncement(false)
  }
  const mention = (member: Person) => {
    setText(text.replace(/@\p{L}*$/u, `@${firstNameOf(member.name)} `))
    box.current?.focus()
  }
  return (
    <div
      className="relative flex-none border-t border-line bg-paper px-3 pt-3 pb-3 sm:px-4"
      data-testid="composer"
    >
      {offered.length > 0 && (
        <ul className="absolute right-3 bottom-full left-3 mb-1 max-h-56 overflow-y-auto panel py-1.5 shadow-lg sm:right-auto sm:w-72">
          {offered.map((member) => (
            <li key={member.id}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => mention(member)}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left hover:bg-paper-2"
              >
                <Avatar name={member.name} size={26} />{' '}
                <span className="font-semibold">{member.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        className={`flex items-end gap-2 rounded-control border p-1.5 pl-3 ${announcement ? 'border-blue bg-blue-tint' : 'border-line-strong bg-paper'} focus-within:border-blue`}
      >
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
          className="min-h-9 flex-1 resize-none bg-transparent py-1.5 leading-snug outline-none placeholder:text-muted"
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
      {announce && (
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[15px] font-semibold">
          <input
            type="checkbox"
            checked={announcement}
            onChange={(event) => setAnnouncement(event.target.checked)}
            className="size-4 accent-[var(--color-blue)]"
            data-testid="announce"
          />
          <Icon name="megaphone" className="text-blue" /> Announcement: email it to everyone
        </label>
      )}
    </div>
  )
}

/** A short line at the foot of the window that goes away by itself: "Reported to PFP's admins." */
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
