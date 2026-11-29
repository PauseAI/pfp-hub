import Link from 'next/link'
import type { ReactNode } from 'react'
import { activeLabel, initialsOf, milesLabel } from '@/lib/format'
import { at, dmPage } from '@/lib/links'
import {
  GROUPS,
  INTERESTS,
  milesBetween,
  placeOf,
  PROFILES,
  type Interest,
  type Person,
  type PersonId,
  type StateId,
} from '@/world'
import { Icon, type IconName } from './icon'

// What People and a profile say of a person in the same way, as on `main`
// (components/person.tsx), and "Message", which stands wherever a person does (Spec 17).

/** A person's circle: their initials, in a size the place sets. */
export function Initials({ name, className }: { name: string; className: string }) {
  return (
    <span
      className={`grid flex-none place-items-center rounded-full bg-ink font-extrabold text-paper ${className}`}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  )
}

function Fact({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <Icon name={icon} className="text-blue" /> <span>{children}</span>
    </li>
  )
}

/** The facts below a name, for a list to hold: where they live, with the miles from the reader, and when they were last active. */
export function Facts({ person, reader }: { person: Person; reader: Person }) {
  return (
    <>
      <Fact icon="pin">
        {placeOf(person.town)}
        {person.id !== reader.id && ` · ${milesLabel(milesBetween(reader.town, person.town))}`}
      </Fact>
      <Fact icon="pulse">{activeLabel(PROFILES[person.id].active)}</Fact>
    </>
  )
}

/** What someone would like to help with: the tags they picked, in the application's order. */
export function Interests({ id }: { id: PersonId }) {
  const picked = (Object.keys(INTERESTS) as Interest[]).filter((tag) =>
    PROFILES[id].interests.includes(tag),
  )
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="interests">
      {picked.map((tag) => (
        <li
          key={tag}
          className="rounded-tag border border-line bg-paper px-2 py-0.5 text-[13px] font-semibold"
        >
          {INTERESTS[tag]}
        </li>
      ))}
    </ul>
  )
}

const STANDINGS = { trial: 'Trial member', member: 'Member', admin: 'Admin' }

/** "Trial member", "Member" or "Admin", and after it "Group lead" for whoever leads a team. */
export function standingOf(id: PersonId): string {
  const leads = GROUPS.some((group) => group.kind === 'team' && group.lead === id)
  return `${STANDINGS[PROFILES[id].standing]}${leads ? ' · Group lead' : ''}`
}

/**
 * "Message": the DM with a person (Spec 17). `label` where the word stands: on People and on a
 * profile; in a list of members it is the icon alone.
 */
export function MessageLink({
  state,
  person,
  className,
  label = false,
}: {
  state: StateId
  person: Person
  className: string
  label?: boolean
}) {
  return (
    <Link
      href={at(state, dmPage(person.id))}
      className={className}
      aria-label={label ? undefined : `Message ${person.name}`}
      title={label ? undefined : `Message ${person.name}`}
      data-testid="message-person"
    >
      <Icon name="message" /> {label && 'Message'}
    </Link>
  )
}
