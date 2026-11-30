import type { ReactNode } from 'react'
import type { PersonRow } from '@/data/profiles'
import { dayOfDate } from '@/lib/days'
import { activeLabel, initialsOf, milesLabel } from '@/lib/format'
import { LEADS } from '@/lib/kinds'
import { HOURS, INTERESTS, STANDINGS, type Interest } from '@/lib/profile'
import { placeOf } from '@/lib/zip'
import { Icon, type IconName } from './icon'

// What a list of people (the map's) and a profile say of a person in the same way (the project
// ",create hub v2", Spec 16; P 20).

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

/**
 * The facts below a name, for a list to hold: where they live, with the miles from the reader
 * where there are some; hours a week; when they were last active; the Discord name of whoever
 * has connected, in bold ink: it is how to reach them. `email` only for admins, on a profile,
 * and `heard`, how somebody else heard about us (`heardLabels` in lib/profile.ts), too.
 */
export function Facts({
  person,
  miles,
  today,
  email = null,
  heard = [],
}: {
  person: PersonRow
  miles: number | null
  today: string
  email?: string | null
  heard?: string[]
}) {
  const place = placeOf(person)
  const active = dayOfDate(person.lastActiveOn)
  return (
    <>
      {place && (
        <Fact icon="pin">
          <span data-testid="place">
            {place}
            {miles !== null && ` · ${milesLabel(miles)}`}
          </span>
        </Fact>
      )}
      {person.hours && <Fact icon="clock">{HOURS[person.hours]} a week</Fact>}
      {active && (
        <Fact icon="pulse">
          <span data-testid="last-active">{activeLabel(active, today)}</span>
        </Fact>
      )}
      {person.discordName && (
        <Fact icon="message">
          <span className="font-bold text-ink" data-testid="discord-name">
            Discord: {person.discordName}
          </span>
        </Fact>
      )}
      {email && (
        <Fact icon="mail">
          <span data-testid="email">{email}</span>
        </Fact>
      )}
      {heard.length > 0 && (
        <Fact icon="join">
          <span data-testid="heard-from">Heard about us through: {heard.join(' · ')}</span>
        </Fact>
      )}
    </>
  )
}

/** What someone would like to help with: the tags they picked, in the application's order. */
export function Interests({ interests }: { interests: readonly string[] }) {
  const picked = (Object.keys(INTERESTS) as Interest[]).filter((tag) => interests.includes(tag))
  if (picked.length === 0) return null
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

type Standing = Pick<PersonRow, 'standing' | 'isAdmin' | 'leads'>

/**
 * "Trial member", "Member" or "Admin" beside a name, and after it "Group lead" or "Team lead"
 * for whoever leads a team: "Member · Group lead". Nothing for whoever is not in the hub.
 */
function standingOf({ standing, isAdmin, leads }: Standing): string | null {
  if (standing !== 'trial' && standing !== 'member') return null
  const words = isAdmin ? STANDINGS.admin : STANDINGS[standing]
  return leads ? `${words} · ${LEADS[leads]}` : words
}

/**
 * In a list of people, as a small red label: unframed, so that a row has about as much red as
 * the blue icon of its town (a stamp's frame tripled it).
 */
export function StandingStamp({ person }: { person: Standing }) {
  const standing = standingOf(person)
  return (
    standing && (
      <span
        className="text-xs leading-[1.5] font-extrabold tracking-[0.08em] whitespace-nowrap text-red uppercase"
        data-testid="standing"
      >
        {standing}
      </span>
    )
  )
}

/** On a profile, as the red chip of the page's head, beside the name. */
export function StandingChip({ person }: { person: Standing }) {
  const standing = standingOf(person)
  return (
    standing && (
      <span
        className="rounded-tag bg-red px-2 py-[3px] text-[13px] leading-[1.3] font-extrabold tracking-[0.07em] whitespace-nowrap text-paper uppercase"
        data-testid="standing"
      >
        {standing}
      </span>
    )
  )
}
