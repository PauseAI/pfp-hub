import Link from 'next/link'
import { FilterForm } from '@/components/filter-form'
import { Choice, FormActions, TagPicker } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Facts, Initials, Interests, StandingStamp } from '@/components/person'
import { button, Empty, PageHead } from '@/components/ui'
import type { Hours } from '@/generated/prisma/client'
import { listPeople, type PersonRow } from '@/data/profiles'
import { hubToday } from '@/lib/days'
import { HOURS, INTERESTS, type Interest } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { personMiles, pointOfZip } from '@/lib/zip'

/** The filter of hours: whoever chose at least so many; "Any" takes everyone. */
const AT_LEAST = {
  any: 'Any',
  from_2_to_5: '2 or more',
  from_5_to_10: '5 or more',
  over_10: 'Over 10',
} as const satisfies Record<'any' | Exclude<Hours, 'under_1' | 'from_1_to_2'>, string>
type Least = keyof typeof AT_LEAST
const ORDER = Object.keys(HOURS) as Hours[]

type Filter = { interests: Interest[]; least: Least }

/** The filters from the address: what is not one of them counts for nothing. */
function filterOf(query: Record<string, string | string[] | undefined>): Filter {
  const picked = [query.interests ?? []].flat()
  const least = typeof query.hours === 'string' ? query.hours : ''
  return {
    interests: (Object.keys(INTERESTS) as Interest[]).filter((key) => picked.includes(key)),
    least: Object.hasOwn(AT_LEAST, least) ? (least as Least) : 'any',
  }
}

/**
 * Whoever has every one of the interests picked (Simon, 2026-11-29; before, any of them), and
 * at least the hours: none picked, everyone.
 */
function passes(person: PersonRow, { interests, least }: Filter): boolean {
  const hours =
    least === 'any' ||
    (person.hours !== null && ORDER.indexOf(person.hours) >= ORDER.indexOf(least))
  return hours && interests.every((key) => person.interests.includes(key))
}

// People (the project ",create hub v2", Spec 16; P 20): everyone in the hub, nearest first, a
// row each that opens their profile, for trial members as for members. The two filters are a
// form that sends itself on every change (`FilterForm`), which the server answers, so that
// they work without JavaScript too, with the button that only then shows; on a phone they are
// folded behind "Filters" (an address of its own), so that the first screen shows people, and
// stay unfolded once the form was sent (its query names the hours). Nobody is invited
// from here: the quest that comes with a local community sends its members here to message
// those near them on Discord.
export default async function PeoplePage({ searchParams }: PageProps<'/people'>) {
  const person = await requireInHub()
  const [people, query] = await Promise.all([listPeople(person), searchParams])
  const filter = filterOf(query)
  const unfolded =
    query.filters !== undefined || query.hours !== undefined || filter.interests.length > 0
  const today = hubToday()
  const from = person.zip ? pointOfZip(person.zip) : null
  const rows = (people ?? [])
    .map((one) => ({ person: one, miles: personMiles(from, one.zip) }))
    // Nearest first; whoever's miles are not known last, by name as listPeople gives them.
    .sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity))
  const shown = rows.filter((row) => passes(row.person, filter))

  return (
    <HubFrame person={person} tab="people" wide>
      <PageHead title="People" />
      {!unfolded && (
        <Link
          href="/people?filters"
          className={`${button.tool} mb-3 sm:hidden`}
          data-testid="filters-toggle"
        >
          Filters <Icon name="down" />
        </Link>
      )}
      <FilterForm
        action="/people"
        className={`${unfolded ? 'flex' : 'hidden'} flex-col gap-5 panel p-[18px] sm:flex sm:p-6`}
        testId="filters"
      >
        <TagPicker
          name="interests"
          legend="Interests"
          tags={INTERESTS}
          picked={filter.interests}
          testId="filter-interests"
        />
        <Choice
          name="hours"
          legend="Hours a week"
          options={AT_LEAST}
          defaultValue={filter.least}
          testId="filter-hours"
        />
        <noscript>
          <FormActions>
            <button className={button.secondary} data-testid="filter">
              Filter
            </button>
          </FormActions>
        </noscript>
      </FilterForm>
      <p className="mt-3 mb-2 text-[15px] text-muted sm:mt-6" data-testid="people-count">
        {shown.length < rows.length && `${shown.length} of `}
        {rows.length === 1 ? '1 person' : `${rows.length} people`}
      </p>
      {shown.length > 0 ? (
        <ul className="panel overflow-hidden" data-testid="people">
          {shown.map(({ person: one, miles }) => (
            <li
              key={one.id}
              className="relative flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line p-4 first:border-t-0 has-[h3_a:hover]:bg-paper-2 sm:px-5"
              data-testid="person"
            >
              <Initials name={one.name} className="size-11 self-start text-base sm:self-center" />
              <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1.5">
                <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[19px] leading-tight font-extrabold tracking-[-0.01em]">
                  <Link
                    href={`/people/${one.id}`}
                    className="after:absolute after:inset-0 hover:underline"
                  >
                    {one.name}
                  </Link>
                  <StandingStamp person={one} />
                </h3>
                <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted">
                  <Facts person={one} miles={miles} today={today} />
                </ul>
                <Interests interests={one.interests} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty testId="nobody">
          {rows.length > 0 ? 'Nobody matches these filters.' : 'Nobody else is in the hub yet.'}
        </Empty>
      )}
    </HubFrame>
  )
}
