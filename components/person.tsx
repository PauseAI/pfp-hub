import { activeLabel, initialsOf, milesLabel } from '@/lib/format'
import { HOURS, TAGS, type PersonView, type Tag } from '@/world'
import { MetaItem } from './ui'

// What People and a profile say of a person in the same way.

/** A person's square: their initials, in a size the place sets. */
export function Initials({ name, className }: { name: string; className: string }) {
  return (
    <span
      className={`grid flex-none place-items-center bg-ink font-extrabold text-white ${className}`}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  )
}

/**
 * The facts below a name, for a list to hold (`MetaList` on a profile, a smaller one in a row
 * of People): town and state with the miles from the volunteer, hours a week, when they were
 * last active, and the Discord name of whoever has joined our Discord, in bold ink: it is how
 * to reach them. Never an email address.
 */
export function Facts({ person }: { person: PersonView }) {
  return (
    <>
      <MetaItem icon="pin">
        {person.town}
        {person.miles !== null && ` · ${milesLabel(person.miles)}`}
      </MetaItem>
      <MetaItem icon="clock">{HOURS[person.hours]} a week</MetaItem>
      <MetaItem icon="pulse">
        <span data-testid="last-active">{activeLabel(person.active)}</span>
      </MetaItem>
      {person.discord && (
        <MetaItem icon="message">
          <span className="font-bold text-ink" data-testid="discord-name">
            Discord: {person.discord}
          </span>
        </MetaItem>
      )}
    </>
  )
}

/** What someone would like to help with: the tags they picked, in the tags' order. */
export function Interests({ person }: { person: PersonView }) {
  const picked = (Object.keys(TAGS) as Tag[]).filter((tag) => person.interests.includes(tag))
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="interests">
      {picked.map((tag) => (
        <li key={tag} className="border border-line bg-white px-2 py-0.5 text-[13px] font-semibold">
          {TAGS[tag]}
        </li>
      ))}
    </ul>
  )
}
