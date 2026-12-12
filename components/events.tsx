import Link from 'next/link'
import type { GroupEvent } from '@/data/events'
import { eventWhenLabel, webLink } from '@/lib/format'
import { eventFormPath } from '@/lib/links'
import { EventMark } from './group-cards'
import { Icon } from './icon'
import { Block, button, EmailedEvent, Empty } from './ui'

/**
 * A project's or a team's events on its page (rule 71; since 2026-12-10, the vault's item
 * "consider revamping projects so it's not project level quest vs collab but task level", Spec
 * 10): a section of its own. Each says its title, its day and time where it has them, and
 * below, where it is (since 2026-12-12); one with a link opens it, out of the hub. Whoever edits
 * the group's texts adds them (`adds`): since 2026-12-11 (Simon) the section stands for them
 * also where it has none, and has "Add an event", whose form leads back here; for everybody else
 * it stands only where there is an event to show. After Save added one it says to how many it
 * was emailed (rule 72).
 */
export function Events({
  events,
  adds = null,
  told,
}: {
  events: GroupEvent[]
  /** The group whose events the reader adds (rule 71); null where they add none. */
  adds?: { slug: string } | null
  /** To how many a new one was emailed (rule 72), from the query. */
  told?: string | string[]
}) {
  if (events.length === 0 && !adds) return null
  return (
    <Block title="Events" id="events" testId="events">
      <EmailedEvent count={told} />
      {events.length > 0 ? (
        <ul className="panel overflow-hidden">
          {events.map((event) => (
            <Event key={event.id} event={event} />
          ))}
        </ul>
      ) : (
        // A line that says what an event can be, which Simon asked for (2026-12-11): an
        // exception to `CLAUDE.md`, rule 5.
        <Empty testId="no-events">No events yet. Add your calls, meetups and Luma events.</Empty>
      )}
      {adds && (
        <div className="mt-4">
          <Link
            href={eventFormPath(adds, undefined, true)}
            className={button.tool}
            data-testid="add-event"
          >
            Add an event
          </Link>
        </div>
      )}
    </Block>
  )
}

function Event({ event }: { event: GroupEvent }) {
  const link = webLink(event.link)
  const when = eventWhenLabel(event)
  const title = <span className="text-[17px] font-bold">{event.title}</span>
  return (
    <li
      className="relative flex items-start gap-3 border-line px-4 py-3.5 not-first:border-t"
      data-testid="event"
    >
      <span className="pt-[3px]">
        <EventMark />
      </span>
      <div className="min-w-0 flex-1">
        {link ? (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="after:absolute after:inset-0 hover:underline"
            data-testid="event-link"
          >
            {title}
          </a>
        ) : (
          title
        )}
        {when && (
          <p className="text-[15px] font-semibold" data-testid="event-when">
            {when}
          </p>
        )}
        {event.location && (
          <p className="text-[15px] text-muted" data-testid="event-where">
            {event.location}
          </p>
        )}
      </div>
      {link && <Icon name="external" className="mt-1 flex-none text-muted" />}
    </li>
  )
}
