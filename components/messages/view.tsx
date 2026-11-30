import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import type { Channel, ChannelPage, ShownMessage } from '@/data/messages'
import type { Person } from '@/data/people'
import { clockLabel, dayIn, dayLine, initialsOf, membersLabel } from '@/lib/format'
import { channelPath, groupPath, MESSAGES_PATH, profilePath } from '@/lib/links'
import { timeZoneOf } from '@/lib/map'
import { FeedbackButton } from '../feedback'
import { PrivacyLink } from '../hub-frame'
import { Icon } from '../icon'
import { button } from '../ui'
import { Composer } from './composer'
import { LiveSignal } from './live'

// Messages (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// its look is the prototype's, the vault's project ",create messaging prototype", whose markup
// and styles these are: M 29). The page fills the window below the top bar (`fill` of
// HubFrame): on a laptop the list of conversations on the left and the conversation beside
// it; on a phone each a screen of its own. All of it is rendered on the server, with every
// request (M 21); what runs in the browser is the signal (live.tsx) and the box (composer.tsx).

/**
 * The time zone a reader's times are said in (M 15): that of their ZIP code's state, Eastern
 * where that says nothing. The browser's own, once the hub notes it, comes before it.
 */
function zoneOf(person: Person): string {
  return person.state ? timeZoneOf(person.state) : 'America/New_York'
}

/**
 * The whole of Messages: the list of the person's channels and, where one is open, that
 * channel. `now` is the moment the page was rendered at, before it read anything: the signal
 * asks the hub what changed since (live.tsx).
 */
export function MessagesView({
  person,
  channels,
  open,
  now,
}: {
  person: Person
  channels: Channel[]
  open: ChannelPage | null
  now: Date
}) {
  // Nothing to list and nothing open: the list's pane alone, at every width.
  const nothing = channels.length === 0 && !open
  return (
    <div
      className="flex min-h-0 w-full flex-1 border-line bg-paper lg:border-x"
      data-testid="messages-page"
    >
      <aside
        className={`${open ? 'hidden' : 'flex'} min-h-0 w-full flex-col overflow-y-auto border-line bg-paper-2 lg:flex ${nothing ? '' : 'lg:w-[360px] lg:flex-none lg:border-r'}`}
        data-testid="conversation-list"
      >
        <ConversationList channels={channels} open={open?.id ?? null} />
      </aside>
      {!nothing && (
        <section className={`${open ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col lg:flex`}>
          {open ? (
            <ChannelPane channel={open} person={person} now={now} />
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
      <LiveSignal open={open?.id ?? null} renderedAt={now.getTime()} />
      <FeedbackButton messages offPhone={open !== null} />
    </div>
  )
}

/**
 * The left pane on a laptop, Messages' first screen on a phone (the prototype's Spec 9): the
 * person's channels, their teams' and then their projects', each by name. For whoever is in
 * no team or project, what gets them a channel (its Spec 17). At its foot, on the line of the
 * feedback button and at the other end, the privacy page, which the frame's foot has on every
 * other page.
 */
function ConversationList({ channels, open }: { channels: Channel[]; open: string | null }) {
  const sections: [string, Channel[]][] = [
    ['Teams', channels.filter((channel) => channel.team)],
    ['Projects', channels.filter((channel) => !channel.team)],
  ]
  return (
    <>
      <nav
        className={channels.length === 0 ? 'mx-auto w-full max-w-[560px] lg:pt-2' : ''}
        aria-label="Conversations"
      >
        <div className="px-4 pt-6 pb-2 lg:px-5">
          <h1 className="text-[34px] leading-[1.05] font-black tracking-[-0.035em] text-ink">
            Messages
          </h1>
        </div>
        {channels.length === 0 && <NoChannels />}
        {sections.map(
          ([title, list]) =>
            list.length > 0 && (
              <section key={title}>
                <h2 className="px-4 pt-5 pb-1.5 text-[12px] font-extrabold tracking-[0.08em] text-muted uppercase lg:px-5">
                  {title}
                </h2>
                {list.map((channel) => (
                  <Link
                    key={channel.id}
                    href={channelPath(channel.id)}
                    aria-current={open === channel.id ? 'page' : undefined}
                    className={`flex items-center gap-3 px-4 py-2.5 lg:mx-2 lg:rounded-control lg:px-3 lg:py-2 ${open === channel.id ? 'bg-blue-tint' : 'hover:bg-paper'}`}
                    data-testid="row"
                  >
                    <GroupMark team={channel.team} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{channel.name}</span>
                  </Link>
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

/**
 * The middle pane on a laptop, a screen of its own on a phone: a channel's head, its messages
 * and the box to write in. The messages' pane begins at its newest message, and stays there
 * as messages come while the reader is at its end, with or without scripts: it is laid out
 * from its end (`flex-col-reverse` around the messages, which stand in the order written).
 */
function ChannelPane({
  channel,
  person,
  now,
}: {
  channel: ChannelPage
  person: Person
  now: Date
}) {
  return (
    <>
      <PaneHead>
        <Link
          href={MESSAGES_PATH}
          className="-ml-2 grid size-10 flex-none place-items-center rounded-full text-xl hover:bg-paper-2 lg:hidden"
          aria-label="Back"
          data-testid="back"
        >
          <Icon name="left" />
        </Link>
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
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto" data-testid="messages">
        <div className="pb-3">
          <MessageRun messages={channel.messages} person={person} now={now} />
        </div>
      </div>
      {channel.ended ? (
        <p
          className="flex-none border-t border-line bg-paper px-4 py-4 text-[15px] text-muted sm:px-5"
          data-testid="channel-ended"
        >
          This project has ended.
        </p>
      ) : (
        <Composer channel={channel.id} placeholder={`Message ${channel.name}`} />
      )}
    </>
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
 * Messages in the order written, with a line above each day, by the reader's clock (`zoneOf`).
 * One that follows its author's own within ten minutes stands without their name.
 */
function MessageRun({
  messages,
  person,
  now,
}: {
  messages: ShownMessage[]
  person: Person
  now: Date
}) {
  const zone = zoneOf(person)
  const today = dayIn(now, zone)
  return messages.map((message, index) => {
    const before = messages[index - 1]
    const day = dayIn(message.at, zone)
    const first = !before || dayIn(before.at, zone) !== day
    const follows =
      !first &&
      before.author.id === message.author.id &&
      message.at.getTime() - before.at.getTime() < 10 * 60_000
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
        <MessageItem message={message} follows={follows} own={person.id} zone={zone} />
      </Fragment>
    )
  })
}

/**
 * One message: its author, who opens their profile, and its hour, both left out where it
 * follows the same author's, and its text, with its line breaks. No profile is fetched ahead:
 * a channel names its authors many times over.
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
  const { author } = message
  const profile = author.id === own ? '/me' : author.inHub ? profilePath(author.id) : null
  return (
    <div
      className={`group relative flex gap-3 px-4 hover:bg-paper-2/60 sm:px-5 ${follows ? 'py-0.5' : 'pt-2.5 pb-1'}`}
      data-testid="message"
    >
      <div className="w-9 flex-none">
        {/* The name beside it is the link a keyboard and a screen reader get. */}
        {!follows &&
          (profile ? (
            <Link href={profile} prefetch={false} tabIndex={-1} aria-hidden="true">
              <Avatar name={author.name} />
            </Link>
          ) : (
            <Avatar name={author.name} />
          ))}
      </div>
      <div className="min-w-0 flex-1">
        {!follows && (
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
        )}
        <p className="whitespace-pre-wrap" data-testid="message-text">
          {message.text}
        </p>
      </div>
    </div>
  )
}

/** A person's circle, with their initials. */
function Avatar({ name, size = 36 }: { name: string; size?: number }) {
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
function GroupMark({ team, size = 36 }: { team: boolean; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-blue-tint text-blue"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }}
      aria-hidden="true"
    >
      <Icon name={team ? 'users' : 'flag'} />
    </span>
  )
}
