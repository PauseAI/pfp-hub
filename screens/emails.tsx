import Link from 'next/link'
import type { ReactNode } from 'react'
import { EmailButton, EmailPage } from '@/components/email'
import { clockLabel, dayLabel, firstNameOf, weekdayLabel } from '@/lib/format'
import { at, dmPage, ME, messagesPage } from '@/lib/links'
import {
  digestEmail,
  GROUPS,
  mentionsIn,
  PEOPLE,
  RALLY_TASKS,
  unreadEmail,
  type Emailed,
  type Message,
  type PersonId,
  type View,
} from '@/world'

// The two emails by which a message reaches someone who isn't looking (Spec 13), each as the
// state's person got it last. What goes into which is the world's `emailOf`.

const taskOf = (message: Message | null) => RALLY_TASKS.find((task) => task.slug === message?.task)
const nameOf = (message: Message) => PEOPLE[message.by as PersonId].name

/** Where a reply was written: "in the discussion of Order signs and a banner", "in a thread". */
function threadOf({ root }: Emailed): string {
  const task = taskOf(root)
  return task ? `in the discussion of ${task.title}` : 'in a thread'
}

/** What the hub wrote itself, as a sentence. */
function hubLine({ hub }: Message): string {
  if (!hub) return ''
  const who = PEOPLE[hub.who]
  if (hub.kind === 'joined') return `${who.name} joined from ${who.town}.`
  const task = RALLY_TASKS.find((each) => each.slug === hub.task)!
  return hub.kind === 'done'
    ? `${who.name} marked ${task.title} done.`
    : `${task.title} was due ${dayLabel(task.due!)} and is still open. ${who.name} has it.`
}

/** A message's words as an email quotes them. */
function Quote({ message }: { message: Message }) {
  return <p className="border-l-4 border-line pl-3 whitespace-pre-wrap">{message.text}</p>
}

/** The line at an email's foot: why it came, and the way to the profile's list (Spec 13). */
function Foot({ view, children }: { view: View; children: ReactNode }) {
  return (
    <p className="mt-8 border-t border-line pt-4 text-sm leading-5 text-muted">
      {children}{' '}
      <Link href={`${at(view.state, ME)}#email`} className="underline" data-testid="email-settings">
        Change what we email you
      </Link>
    </p>
  )
}

/** What happened, as the line above a quoted message and as the subject of an email about it alone. */
function happened(item: Emailed, me: PersonId): string {
  const { message, conversation, root } = item
  const name = nameOf(message)
  if (conversation.kind === 'dm') {
    const about = GROUPS.find((group) => group.slug === message.card)
    return about ? `${name} asked about ${about.name}` : `${name} wrote to you`
  }
  if (message.announcement) return `${name} announced in ${conversation.name}`
  const did = mentionsIn(message.text, conversation.members).includes(me)
    ? 'mentioned you'
    : 'replied'
  return `${name} ${did} in ${conversation.name}${root ? `, ${threadOf(item)}` : ''}`
}

/**
 * The email about what was unread for ten minutes: every such message with what it is, its
 * words, and a button that opens it in the hub.
 */
export function UnreadEmailPage({ view }: { view: View }) {
  const { sent, items } = unreadEmail(view)!
  const me = view.me.id
  const authors = new Set(items.map(({ message }) => message.by))
  const subject =
    items.length === 1
      ? happened(items[0], me)
      : authors.size === 1
        ? `${items.length} new messages from ${nameOf(items[0].message)}`
        : `${items.length} new messages in the volunteer hub`
  return (
    <EmailPage
      subject={subject}
      to={view.me.name}
      sent={`${weekdayLabel(sent)}, ${clockLabel(sent)}`}
    >
      {items.map((item) => {
        const { message, conversation, root } = item
        const first = firstNameOf(nameOf(message))
        const [page, label] =
          conversation.kind === 'dm'
            ? [dmPage(conversation.other!.id), `Answer ${first}`]
            : root
              ? [messagesPage(conversation.page, root.id), 'Open the thread']
              : [messagesPage(conversation.page), 'Open the channel']
        return (
          <div key={message.id} className="mb-6" data-testid="email-item">
            <p className="mb-2">
              <strong>{happened(item, me)}</strong>, {clockLabel(message.at)}:
            </p>
            <Quote message={message} />
            <div className="mt-4">
              <EmailButton href={at(view.state, page)}>{label}</EmailButton>
            </div>
          </div>
        )
      })}
      <Foot view={view}>
        You get this email when a message for you has been unread in the hub for 10 minutes.
      </Foot>
    </EmailPage>
  )
}

/**
 * The daily digest: what else was written the day before in the channels the person set to
 * "Everything", channel by channel, in the order it was written.
 */
export function DigestEmailPage({ view }: { view: View }) {
  const { sent, channels } = digestEmail(view)!
  const subject =
    channels.length === 1
      ? `Yesterday in ${channels[0].conversation.name}`
      : 'Yesterday in your channels'
  return (
    <EmailPage
      subject={subject}
      to={view.me.name}
      sent={`${weekdayLabel(sent)}, ${clockLabel(sent)}`}
    >
      {channels.map(({ conversation, items }) => (
        <div key={conversation.id} className="mb-6" data-testid="email-channel">
          {channels.length > 1 && <p className="mb-3 text-lg font-bold">{conversation.name}</p>}
          {items.map((item) => {
            const { message, root } = item
            const task = taskOf(message)
            return message.hub ? (
              <p key={message.id} className="mb-4 text-muted">
                {hubLine(message)}
              </p>
            ) : (
              <div key={message.id} className="mb-4">
                <p className="mb-2">
                  <strong>{nameOf(message)}</strong>, {clockLabel(message.at)}
                  {root && `, ${threadOf(item)}`}
                  {task && `, about ${task.title}`}:
                </p>
                <Quote message={message} />
              </div>
            )
          })}
          <EmailButton href={at(view.state, messagesPage(conversation.page))}>
            Open the channel
          </EmailButton>
        </div>
      ))}
      <Foot view={view}>You get this once a day for the channels you set to “Everything”.</Foot>
    </EmailPage>
  )
}
