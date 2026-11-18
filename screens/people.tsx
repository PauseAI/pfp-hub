import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { PeopleFilter } from '@/components/people-filter'
import { Facts, Initials, Interests, Invite } from '@/components/person'
import { PageHead } from '@/components/ui'
import { at, personPage } from '@/lib/links'
import { HOURS, STANDINGS, TAGS, type Hours, type PersonView, type View } from '@/world'

/** The filter of hours: the least of the application's choices that someone shown has picked. */
const AT_LEAST: Record<Hours, string> = {
  from_1_to_2: 'Any',
  from_2_to_5: '2 or more',
  from_5_to_10: '5 or more',
  over_10: 'Over 10',
}

/**
 * People (Spec 20): everyone accepted, nearest first, a row each that opens their profile.
 * The two filters work in the browser (components/people-filter.tsx).
 */
export function PeoplePage({ view }: { view: View }) {
  const hours = Object.keys(HOURS) as Hours[]
  return (
    <HubFrame view={view} tab="people" wide>
      <PageHead eyebrow="Nearest first" title="People" />
      <PeopleFilter
        tags={TAGS}
        hours={Object.fromEntries(hours.map((choice, index) => [index, AT_LEAST[choice]]))}
        people={view.people.map((person) => ({
          id: person.id,
          interests: person.interests,
          hours: hours.indexOf(person.hours),
          row: <PersonRow view={view} person={person} />,
        }))}
      />
    </HubFrame>
  )
}

/**
 * One person of the list. The name's link lies over the whole row, the invitation above it.
 * Beside the name, as a small red stamp like a card's: "Trial member" or "Member".
 */
function PersonRow({ view, person }: { view: View; person: PersonView }) {
  return (
    <>
      <Initials name={person.name} className="size-11 self-start text-base sm:self-center" />
      <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1.5">
        <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[19px] leading-tight font-extrabold tracking-[-0.01em]">
          <Link
            href={at(view.state, personPage(person.id, view.me.id))}
            className="after:absolute after:inset-0 hover:underline"
          >
            {person.name}
          </Link>
          <span
            className="border-2 border-red px-1.5 text-xs leading-[1.5] font-extrabold tracking-[0.08em] whitespace-nowrap text-red uppercase"
            data-testid="standing"
          >
            {STANDINGS[person.standing]}
          </span>
        </h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted">
          <Facts person={person} />
        </ul>
        <Interests person={person} />
      </div>
      <Invite view={view} person={person} className="relative" />
    </>
  )
}
