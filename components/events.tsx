import type { GroupEvent } from '@/data/events'
import { eventWhenLabel, webLink } from '@/lib/format'
import { EventMark } from './group-cards'
import { Icon } from './icon'
import { Block } from './ui'

/**
 * A project's or a team's events on its page (rule 71; since 2026-12-10, the vault's item
 * "consider revamping projects so it's not project level quest vs collab but task level", Spec
 * 10): a section of its own, which stands only where there is an event to show. Each says its
 * title, and its day and time where it has them; one with a link opens it, out of the hub.
 * Whoever edits the group's texts adds them in its Manage.
 */
export function Events({ events }: { events: GroupEvent[] }) {
  if (events.length === 0) return null
  return (
    <Block title="Events" id="events" testId="events">
      <ul className="panel overflow-hidden">
        {events.map((event) => (
          <Event key={event.id} event={event} />
        ))}
      </ul>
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
      </div>
      {link && <Icon name="external" className="mt-1 flex-none text-muted" />}
    </li>
  )
}
