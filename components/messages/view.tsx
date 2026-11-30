import { cookies } from 'next/headers'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import type { ChannelPage, ConversationList, DmPage, Row, ShownMessage } from '@/data/messages'
import type { Person } from '@/data/people'
import { clockLabel, dayIn, dayLine, firstNameOf, membersLabel, whenLabel } from '@/lib/format'
import { channelPath, dmPath, fromPath, groupPath, MESSAGES_PATH, profilePath } from '@/lib/links'
import { timeZoneOf } from '@/lib/map'
import { ZONE_COOKIE, zoneIn } from '@/lib/zone'
import { FeedbackButton } from '../feedback'
import { PrivacyLink } from '../hub-frame'
import { Icon } from '../icon'
import { button, quietAction } from '../ui'
import { Composer } from './composer'
import { Conversation, NewLine, PendingMessages } from './conversation'
import { LiveSignal } from './live'
import { Avatar, GroupMark } from './parts'
import { ZoneNote } from './zone'

// Messages (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// its look is the prototype's, the vault's project ",create messaging prototype", whose markup
// and styles these are: M 29). The page fills the window below the top bar (`fill` of
// HubFrame): on a laptop the list of conversations on the left and the conversation beside
// it; on a phone each a screen of its own. All of it is rendered on the server, with every
// request (M 21); what runs in the browser is the signal (live.tsx), the box (composer.tsx),
// what a conversation's pane keeps and tells (conversation.tsx) and the note of the browser's
// time zone (zone.tsx).

/**
 * The time zone a reader's times are said in (M 15): their browser's, once it has said it
 * (lib/zone.ts); before, that of their ZIP code's state, Eastern where that says nothing.
 */
export async function zoneOf(person: Person): Promise<string> {
  const noted = zoneIn((await cookies()).get(ZONE_COOKIE)?.value)
  return noted ?? (person.state ? timeZoneOf(person.state) : 'America/New_York')
}

/** The conversation a page has open: a channel, or a DM. */
export type Open = { channel: ChannelPage; dm?: never } | { dm: DmPage; channel?: never }

/** What names a conversation among a list's rows and on its page. */
const keyOf = (row: Pick<Row, 'id' | 'kind'>) => `${row.kind === 'dm' ? 'dm' : 'channel'}:${row.id}`
const openKey = (open: Open | null) =>
  open?.channel ? `channel:${open.channel.id}` : open?.dm ? `dm:${open.dm.other.id}` : null

/**
 * The count beside the tab (the prototype's Spec 9): the conversations of the list that have
 * something unread, but for the one the page has open, which its reader is reading.
 */
export function unreadCount(list: ConversationList, open: Open | null): number {
  const opened = openKey(open)
  return [...list.teams, ...list.projects, ...list.dms].filter(
    (row) => row.unread > 0 && keyOf(row) !== opened,
  ).length
}

/**
 * The whole of Messages: the list of the person's conversations and, where one is open, that
 * conversation. `now` is the moment the page was rendered at, before it read anything: the
 * signal asks the hub what changed since (live.tsx).
 */
export function MessagesView({
  person,
  list,
  open,
  now,
  zone,
}: {
  person: Person
  list: ConversationList
  open: Open | null
  now: Date
  zone: string
}) {
  const rows = list.teams.length + list.projects.length + list.dms.length
  // Nothing to list and nothing open: the list's pane alone, at every width.
  const nothing = rows === 0 && !open
  return (
    <div
      className="flex min-h-0 w-full flex-1 border-line bg-paper lg:border-x"
      data-testid="messages-page"
    >
      <aside
        className={`${open ? 'hidden' : 'flex'} min-h-0 w-full flex-col overflow-y-auto border-line bg-paper-2 lg:flex ${nothing ? '' : 'lg:w-[360px] lg:flex-none lg:border-r'}`}
        data-testid="conversation-list"
      >
        <ConversationsList list={list} open={openKey(open)} now={now} zone={zone} wide={nothing} />
      </aside>
      {!nothing && (
        <section className={`${open ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col lg:flex`}>
          {open?.channel ? (
            <ChannelPane
              key={keyOf({ kind: 'team', id: open.channel.id })}
              channel={open.channel}
              person={person}
              now={now}
              zone={zone}
            />
          ) : open?.dm ? (
            <DmPane
              key={keyOf({ kind: 'dm', id: open.dm.other.id })}
              dm={open.dm}
              person={person}
              now={now}
              zone={zone}
            />
          ) : (
            <div className="grid flex-1 place-items-center text-muted" data-testid="placeholder">
              <p className="flex flex-col items-center gap-3 text-[17px] font-semibold">
                <Icon name="message" className="text-4xl text-line-strong" />
                Pick a conversation
              </p>
            </div>
          )}
        </section>
      )}
      <LiveSignal open={open?.channel?.id ?? null} renderedAt={now.getTime()} />
      <ZoneNote zone={zone} />
      <FeedbackButton messages offPhone={open !== null} />
    </div>
  )
}

/**
 * The left pane on a laptop, Messages' first screen on a phone (the prototype's Spec 9): the
 * person's teams', projects' and direct messages' conversations, each with its newest message
 * and when it was written, an unread one bold, with its count in blue. For whoever is in no
 * team or project, at its top, what gets them a channel (its Spec 17), also once they have a
 * DM (its Uncertain choice 27). `wide`: Messages holds nothing, and the list is all there is.
 * At its foot, on the line of the feedback button and at the other end, the privacy page,
 * which the frame's foot has on every other page.
 */
function ConversationsList({
  list,
  open,
  now,
  zone,
  wide,
}: {
  list: ConversationList
  open: string | null
  now: Date
  zone: string
  wide: boolean
}) {
  const sections: [string, Row[]][] = [
    ['Teams', list.teams],
    ['Projects', list.projects],
    ['Direct messages', list.dms],
  ]
  return (
    <>
      <nav
        className={wide ? 'mx-auto w-full max-w-[560px] lg:pt-2' : ''}
        aria-label="Conversations"
      >
        <div className="px-4 pt-6 pb-2 lg:px-5">
          <h1 className="text-[34px] leading-[1.05] font-black tracking-[-0.035em] text-ink">
            Messages
          </h1>
        </div>
        {list.teams.length + list.projects.length === 0 && <NoChannels />}
        {sections.map(
          ([title, rows]) =>
            rows.length > 0 && (
              <section key={title}>
                <h2 className="px-4 pt-5 pb-1.5 text-[12px] font-extrabold tracking-[0.08em] text-muted uppercase lg:px-5">
                  {title}
                </h2>
                {rows.map((row) => (
                  <ConversationRow
                    key={keyOf(row)}
                    row={row}
                    current={open === keyOf(row)}
                    now={now}
                    zone={zone}
                  />
                ))}
              </section>
            ),
        )}
      </nav>
      <p className="mt-auto flex px-4 pt-10 pb-6 sm:pb-8 lg:justify-end lg:px-5">
        <PrivacyLink />
      </p>
    </>
  )
}

/** A conversation's unread count in the list, in blue (the prototype's Uncertain choice 5). */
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

/**
 * A row of the list: the conversation's mark and name, when its newest message was written and
 * who wrote what, on one line, and its unread count, bold where it has one. The one the page
 * has open is marked, and counts nothing: it is being read.
 */
function ConversationRow({
  row,
  current,
  now,
  zone,
}: {
  row: Row
  current: boolean
  now: Date
  zone: string
}) {
  const count = current ? 0 : row.unread
  const bold = count > 0
  const { last } = row
  return (
    <Link
      href={row.kind === 'dm' ? dmPath(row.id) : channelPath(row.id)}
      aria-current={current ? 'page' : undefined}
      className={`flex items-center gap-3 px-4 py-2.5 lg:mx-2 lg:rounded-control lg:px-3 lg:py-2 ${current ? 'bg-blue-tint' : 'hover:bg-paper'}`}
      data-testid="row"
    >
      {row.kind === 'dm' ? <Avatar name={row.name} /> : <GroupMark team={row.kind === 'team'} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            className={`min-w-0 flex-1 truncate ${bold ? 'font-extrabold' : 'font-semibold'}`}
            data-testid="row-name"
          >
            {row.name}
          </span>
          {last && (
            <time
              dateTime={last.at.toISOString()}
              className={`flex-none text-[12px] ${bold ? 'font-bold text-ink' : 'text-muted'}`}
              data-testid="row-when"
            >
              {whenLabel(last.at, now, zone)}
            </time>
          )}
        </span>
        {last && (
          <span className="flex items-center gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-sm ${bold ? 'text-ink' : 'text-muted'}`}
              data-testid="row-line"
            >
              {last.mine ? 'You' : firstNameOf(last.author)}: {last.text.replace(/\s+/g, ' ')}
            </span>
            <Count count={count} />
          </span>
        )}
      </span>
      {!last && <Count count={count} />}
    </Link>
  )
}

/** Messages for whoever is in no team or project: what gets them a channel. */
function NoChannels() {
  return (
    <div className="px-4 pt-3 lg:px-5" data-testid="empty">
      <div className="panel p-5 sm:p-6">
        <p className="text-[22px] leading-tight font-extrabold tracking-[-0.02em] text-blue">
          No channels yet
        </p>
        <p className="mt-2">Every team and project has a channel. Join one and you’re in it.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/projects" className={button.primary}>
            Find a project
          </Link>
          <Link href="/teams" className="text-[15px] font-bold underline">
            Find a local group
          </Link>
        </div>
      </div>
    </div>
  )
}

/** The way back to the list, on a phone, where the list and a conversation are a screen each. */
function Back() {
  return (
    <Link
      href={MESSAGES_PATH}
      className="-ml-2 grid size-10 flex-none place-items-center rounded-full text-xl hover:bg-paper-2 lg:hidden"
      aria-label="Back"
      data-testid="back"
    >
      <Icon name="left" />
    </Link>
  )
}

/**
 * The middle pane on a laptop, a screen of its own on a phone: a channel's head, its messages
 * and the box to write in, or in a project that has ended a line where the box stood.
 */
function ChannelPane({
  channel,
  person,
  now,
  zone,
}: {
  channel: ChannelPage
  person: Person
  now: Date
  zone: string
}) {
  const path = channelPath(channel.id)
  return (
    <Conversation
      readUpTo={channel.readUpTo?.getTime() ?? null}
      newest={channel.messages.at(-1)?.id ?? null}
    >
      <PaneHead>
        <Back />
        <GroupMark team={channel.team} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
            <Link href={groupPath(channel)} className="hover:underline" data-testid="channel-name">
              {channel.name}
            </Link>
          </h1>
          <p className="text-[13px] leading-snug text-muted" data-testid="channel-line">
            {channel.team ? 'Team' : 'Project'} · {membersLabel(channel.people)}
          </p>
        </div>
      </PaneHead>
      <MessagesPane shown={channel} path={path} person={person} now={now} zone={zone} />
      {channel.ended ? (
        <ClosedLine testId="channel-ended">This project has ended.</ClosedLine>
      ) : (
        <Composer
          to={{ channel: channel.id }}
          path={path}
          placeholder={`Message ${channel.name}`}
          sentAs={crypto.randomUUID()}
        />
      )}
    </Conversation>
  )
}

/**
 * A DM (M 5; the prototype's Spec 5.2 and its Uncertain choice 39): its head names the other
 * person alone, whose profile it opens while they are in the hub; without a message it shows
 * their circle, name and town; and the box, or a line where it stood once the other has no
 * messaging (rule 57).
 */
function DmPane({
  dm,
  person,
  now,
  zone,
}: {
  dm: DmPage
  person: Person
  now: Date
  zone: string
}) {
  const { other } = dm
  const path = dmPath(other.id)
  return (
    <Conversation readUpTo={dm.readUpTo?.getTime() ?? null} newest={dm.messages.at(-1)?.id ?? null}>
      <PaneHead>
        <Back />
        <Avatar name={other.name} />
        <h1 className="min-w-0 flex-1 truncate text-lg leading-tight font-extrabold tracking-[-0.01em] sm:text-xl">
          {other.inHub ? (
            <Link href={profilePath(other.id)} className="hover:underline" data-testid="dm-name">
              {other.name}
            </Link>
          ) : (
            <span data-testid="dm-name">{other.name}</span>
          )}
        </h1>
      </PaneHead>
      <MessagesPane shown={dm} path={path} person={person} now={now} zone={zone}>
        {dm.messages.length === 0 && (
          <div
            className="flex flex-col items-center gap-2 px-6 pt-14 text-center"
            data-testid="dm-start"
          >
            <Avatar name={other.name} size={64} />
            <p className="text-xl font-extrabold">{other.name}</p>
            {other.town && <p className="text-muted">{other.town}</p>}
          </div>
        )}
      </MessagesPane>
      {dm.writes ? (
        <Composer
          to={{ dm: other.id }}
          path={path}
          placeholder={`Message ${firstNameOf(other.name)}`}
          sentAs={crypto.randomUUID()}
        />
      ) : (
        <ClosedLine testId="dm-closed">You can no longer write here.</ClosedLine>
      )}
    </Conversation>
  )
}

/** Where the box stood, in a conversation that takes no message from the reader. */
function ClosedLine({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <p
      className="flex-none border-t border-line bg-paper px-4 py-4 text-[15px] text-muted sm:px-5"
      data-testid={testId}
    >
      {children}
    </p>
  )
}

/** A pane's head: one row, below which the pane scrolls. */
function PaneHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-none items-center gap-3 border-b border-line bg-paper px-4 py-2.5 sm:px-5">
      {children}
    </div>
  )
}

/**
 * A conversation's messages (M 13): its newest, or those from where "Show earlier messages"
 * led, with the way to earlier ones above them, and below them what its box is sending. The
 * pane is laid out from its end (`flex-col-reverse` around the messages, which stand in the
 * order written): it opens at its newest message and stays there as messages come while the
 * reader is at its end, with or without scripts; one scrolled up stays where it is.
 */
function MessagesPane({
  shown,
  path,
  person,
  now,
  zone,
  children,
}: {
  shown: Pick<ChannelPage, 'messages' | 'earlier' | 'readUpTo'>
  path: string
  person: Person
  now: Date
  zone: string
  children?: ReactNode
}) {
  // Without a message, what stands in its place (a DM's other person) stands at the top.
  const none = shown.messages.length === 0
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto" data-testid="messages">
      <div className={none ? 'flex-1 pb-3' : 'pb-3'}>
        {shown.earlier && (
          <p className="flex justify-center px-4 pt-4 pb-1">
            <Link
              href={fromPath(path, shown.earlier)}
              replace
              scroll={false}
              prefetch={false}
              className={quietAction}
              data-testid="earlier"
            >
              Show earlier messages
            </Link>
          </p>
        )}
        {children}
        <MessageRun
          messages={shown.messages}
          counts={shown.readUpTo !== null}
          person={person}
          now={now}
          zone={zone}
        />
        <PendingMessages name={person.name} />
      </div>
    </div>
  )
}

/**
 * Messages in the order written, with a line above each day, by the reader's clock, and the
 * New line above the first one that somebody else wrote after what was read as the
 * conversation opened (M 12; conversation.tsx keeps where), where anything counts for the
 * reader (`counts`). One that follows its author's own within ten minutes stands without
 * their name, but below the New line.
 */
function MessageRun({
  messages,
  counts,
  person,
  now,
  zone,
}: {
  messages: ShownMessage[]
  counts: boolean
  person: Person
  now: Date
  zone: string
}) {
  const today = dayIn(now, zone)
  let others: ShownMessage | null = null
  return messages.map((message, index) => {
    const before = messages[index - 1]
    const day = dayIn(message.at, zone)
    const first = !before || dayIn(before.at, zone) !== day
    const follows =
      !first &&
      before.author.id === message.author.id &&
      message.at.getTime() - before.at.getTime() < 10 * 60_000
    const mine = message.author.id === person.id
    const after = others
    if (!mine) others = message
    return (
      <Fragment key={message.id}>
        {first && (
          <p
            className="my-3 flex items-center gap-3 px-4 text-[13px] font-bold text-muted sm:px-5"
            data-testid="day-line"
          >
            <span className="h-px flex-1 bg-line" />
            {dayLine(day, today)}
            <span className="h-px flex-1 bg-line" />
          </p>
        )}
        {counts && !mine && (
          <NewLine at={message.at.getTime()} after={after?.at.getTime() ?? null}>
            {follows && <AuthorLine message={message} own={person.id} zone={zone} />}
          </NewLine>
        )}
        <MessageItem message={message} follows={follows} own={person.id} zone={zone} />
      </Fragment>
    )
  })
}

/** Where a message's author opens: one's own profile, another's while they are in the hub. */
function profileOf(author: ShownMessage['author'], own: string): string | null {
  return author.id === own ? '/me' : author.inHub ? profilePath(author.id) : null
}

/** A message's author and hour, as its first line. */
function Byline({ message, own, zone }: { message: ShownMessage; own: string; zone: string }) {
  const { author } = message
  const profile = profileOf(author, own)
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      {profile ? (
        <Link
          href={profile}
          prefetch={false}
          className="font-extrabold hover:underline"
          data-testid="author"
        >
          {author.name}
        </Link>
      ) : (
        <span className="font-extrabold" data-testid="author">
          {author.name}
        </span>
      )}
      <time dateTime={message.at.toISOString()} className="text-[13px] text-muted">
        {clockLabel(message.at, zone)}
      </time>
    </p>
  )
}

/** A person's circle beside their message, which opens their profile, as the name does. */
function AuthorMark({ author, own }: { author: ShownMessage['author']; own: string }) {
  const profile = profileOf(author, own)
  // The name beside it is the link a keyboard and a screen reader get.
  return profile ? (
    <Link href={profile} prefetch={false} tabIndex={-1} aria-hidden="true">
      <Avatar name={author.name} />
    </Link>
  ) : (
    <Avatar name={author.name} />
  )
}

/** The author's circle, name and hour above a message that stands without them, below the New line. */
function AuthorLine({ message, own, zone }: { message: ShownMessage; own: string; zone: string }) {
  return (
    <div className="flex gap-3 px-4 pt-2.5 sm:px-5">
      <div className="w-9 flex-none">
        <AuthorMark author={message.author} own={own} />
      </div>
      <div className="min-w-0 flex-1">
        <Byline message={message} own={own} zone={zone} />
      </div>
    </div>
  )
}

/**
 * One message: its author, who opens their profile, and its hour, both left out where it
 * follows the same author's, and its text, with its line breaks. No profile is fetched ahead:
 * a channel names its authors many times over. Its id and moment are for the browser, which
 * tells the hub how far the reader has read (conversation.tsx).
 */
function MessageItem({
  message,
  follows,
  own,
  zone,
}: {
  message: ShownMessage
  follows: boolean
  own: string
  zone: string
}) {
  return (
    <div
      className={`group relative flex gap-3 px-4 hover:bg-paper-2/60 sm:px-5 ${follows ? 'py-0.5' : 'pt-2.5 pb-1'}`}
      data-testid="message"
      data-id={message.id}
      data-at={message.at.getTime()}
    >
      <div className="w-9 flex-none">
        {!follows && <AuthorMark author={message.author} own={own} />}
      </div>
      <div className="min-w-0 flex-1">
        {!follows && <Byline message={message} own={own} zone={zone} />}
        <p className="whitespace-pre-wrap" data-testid="message-text">
          {message.text}
        </p>
      </div>
    </div>
  )
}
