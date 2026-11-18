import { initialsOf, milesLabel } from '@/lib/format'
import { HOURS, NEARBY_MILES, TAGS, type PersonView, type Tag, type View } from '@/world'
import { Act } from './mock'
import { button, MetaItem } from './ui'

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
 * of People): town and state with the miles from the volunteer, hours a week, and the Discord
 * name of whoever has joined our Discord. Never an email address.
 */
export function Facts({ person }: { person: PersonView }) {
  return (
    <>
      <MetaItem icon="pin">
        {person.town}
        {person.miles !== null && ` · ${milesLabel(person.miles)}`}
      </MetaItem>
      <MetaItem icon="clock">{HOURS[person.hours]} a week</MetaItem>
      {person.discord && (
        <MetaItem icon="message">
          <span data-testid="discord-name">Discord: {person.discord}</span>
        </MetaItem>
      )}
    </>
  )
}

/** What someone would like to help with: the tags they picked when they applied, in the tags' order. */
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

/**
 * "Invite to <community>": whoever is in a local community has it beside someone nearby who is
 * not in it. Nothing for everyone else. `className` places it.
 */
export function Invite({
  view,
  person,
  className = '',
}: {
  view: View
  person: PersonView
  className?: string
}) {
  const community = view.teams.find((team) => team.kind === 'community' && team.role !== null)
  if (
    !community ||
    person.miles === null ||
    person.miles > NEARBY_MILES ||
    community.people.some((entry) => entry.person.id === person.id)
  ) {
    return null
  }
  return (
    <Act className={`${button.small} ${className}`} testId="invite">
      Invite to {community.name}
    </Act>
  )
}
