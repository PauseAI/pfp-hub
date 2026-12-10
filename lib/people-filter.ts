import type { Hours } from '@/generated/prisma/client'
import { HOURS, INTERESTS, type Interest } from './profile'

// The filters of the map's people (the vault's task "add a events and groups map", Spec,
// People, 3): interests, of which whoever is shown has at least one picked, whoever has more of
// them first (since 2026-12-09, the vault's item "show close matches in the map's people
// filter"; before, every one picked, as the People page had it), and hours a week, at least so
// many; and a name, any part of it (since 2026-12-02, the vault's item "add a name search to
// the map's people list"). They ride in the address: `interests` once per interest, `hours`,
// `name`. And how many of the people a list shows (Spec, People, 4): `people`.

/** The filter of hours: whoever chose at least so many; "any" takes everyone. */
export const AT_LEAST = {
  any: 'Hours a week',
  from_2_to_5: '2 or more hours',
  from_5_to_10: '5 or more hours',
  over_10: 'Over 10 hours',
} as const satisfies Record<'any' | Exclude<Hours, 'under_1' | 'from_1_to_2'>, string>
export type Least = keyof typeof AT_LEAST

export type PeopleFilter = { interests: Interest[]; least: Least; name: string }

const ORDER = Object.keys(HOURS) as Hours[]

/** The filters from the address: what is not one of them counts for nothing. */
export function filterOf(query: Record<string, string | string[] | undefined>): PeopleFilter {
  const picked = [query.interests ?? []].flat()
  const least = typeof query.hours === 'string' ? query.hours : ''
  return {
    interests: (Object.keys(INTERESTS) as Interest[]).filter((key) => picked.includes(key)),
    least: Object.hasOwn(AT_LEAST, least) ? (least as Least) : 'any',
    name: typeof query.name === 'string' ? query.name.trim() : '',
  }
}

/** Whether a filter leaves anybody out. */
export function filters({ interests, least, name }: PeopleFilter): boolean {
  return interests.length > 0 || least !== 'any' || name !== ''
}

type Filtered = { name: string; interests: string[]; hours: Hours | null }

/** Which of the interests picked somebody has, in the page's order. */
export function matched(person: { interests: string[] }, { interests }: PeopleFilter): Interest[] {
  return interests.filter((key) => person.interests.includes(key))
}

/**
 * Whoever has at least one of the interests picked, at least the hours, and the name typed in
 * any part of theirs, capitals aside: none picked, everyone. `person.name` is the name as the
 * reader reads it (rule 6: "Jane D."), which the map's people carry (`listPeople`), and never
 * one stored whole: a last name typed must find nobody whose name the reader does not read
 * whole (data/map.test.ts holds it).
 */
export function passes(person: Filtered, filter: PeopleFilter): boolean {
  const { interests, least, name } = filter
  const hours =
    least === 'any' ||
    (person.hours !== null && ORDER.indexOf(person.hours) >= ORDER.indexOf(least))
  return (
    hours &&
    (interests.length === 0 || matched(person, filter).length > 0) &&
    person.name.toLowerCase().includes(name.toLowerCase())
  )
}

/**
 * The people a filter leaves, whoever has more of the interests picked first, and among as
 * many in the order they came (nearest first, the viewer first in their own lists): with one
 * interest picked or none, the order they came in.
 */
export function sift<T extends Filtered>(people: T[], filter: PeopleFilter): T[] {
  return people
    .filter((person) => passes(person, filter))
    .map((person) => ({ person, count: matched(person, filter).length }))
    .sort((a, b) => b.count - a.count)
    .map(({ person }) => person)
}

/** A filter as the address carries it: `[name, value]` pairs, none for a filter that takes everyone. */
export function filterQuery({ interests, least, name }: PeopleFilter): [string, string][] {
  return [
    ...interests.map((key): [string, string] => ['interests', key]),
    ...(least === 'any' ? [] : [['hours', least] as [string, string]]),
    ...(name === '' ? [] : [['name', name] as [string, string]]),
  ]
}

/**
 * How many people a list shows (Spec, People, 4): the first 8, with each "Show 50 more" 50
 * more, and at most 508 at once, whatever the address asks for: never every member of the US
 * (at some thousands of members their rows are megabytes).
 */
export const SHOWN = { first: 8, more: 50, most: 508 }

/** How many people the address asks for (`people=58`): the first 8 where it names no number. */
export function shownOf(query: Record<string, string | string[] | undefined>): number {
  const asked = typeof query.people === 'string' && /^\d{1,6}$/.test(query.people)
  return Math.min(SHOWN.most, Math.max(SHOWN.first, asked ? Number(query.people) : 0))
}
