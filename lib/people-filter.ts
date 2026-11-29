import type { Hours } from '@/generated/prisma/client'
import { HOURS, INTERESTS, type Interest } from './profile'

// The two filters of the map's people (the vault's task "add a events and groups map", Spec,
// People, 3), as the People page had them: interests, of which whoever is shown has every one
// picked, and hours a week, at least so many. They ride in the address: `interests` once per
// interest, `hours`. And how many of the people a list shows (Spec, People, 4): `people`.

/** The filter of hours: whoever chose at least so many; "any" takes everyone. */
export const AT_LEAST = {
  any: 'Hours a week',
  from_2_to_5: '2 or more hours',
  from_5_to_10: '5 or more hours',
  over_10: 'Over 10 hours',
} as const satisfies Record<'any' | Exclude<Hours, 'under_1' | 'from_1_to_2'>, string>
export type Least = keyof typeof AT_LEAST

export type PeopleFilter = { interests: Interest[]; least: Least }

const ORDER = Object.keys(HOURS) as Hours[]

/** The filters from the address: what is not one of them counts for nothing. */
export function filterOf(query: Record<string, string | string[] | undefined>): PeopleFilter {
  const picked = [query.interests ?? []].flat()
  const least = typeof query.hours === 'string' ? query.hours : ''
  return {
    interests: (Object.keys(INTERESTS) as Interest[]).filter((key) => picked.includes(key)),
    least: Object.hasOwn(AT_LEAST, least) ? (least as Least) : 'any',
  }
}

/** Whether a filter leaves anybody out. */
export function filters({ interests, least }: PeopleFilter): boolean {
  return interests.length > 0 || least !== 'any'
}

/** Whoever has every one of the interests picked, and at least the hours: none picked, everyone. */
export function passes(
  person: { interests: string[]; hours: Hours | null },
  { interests, least }: PeopleFilter,
): boolean {
  const hours =
    least === 'any' ||
    (person.hours !== null && ORDER.indexOf(person.hours) >= ORDER.indexOf(least))
  return hours && interests.every((key) => person.interests.includes(key))
}

/** A filter as the address carries it: `[name, value]` pairs, none for a filter that takes everyone. */
export function filterQuery({ interests, least }: PeopleFilter): [string, string][] {
  return [
    ...interests.map((key): [string, string] => ['interests', key]),
    ...(least === 'any' ? [] : [['hours', least] as [string, string]]),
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
