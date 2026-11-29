import Link from 'next/link'
import type { ReactNode } from 'react'
import type {
  AreaRow,
  Counts,
  MapData,
  MapEvent,
  MapGroup,
  MapPerson,
  PointPanel,
} from '@/data/map'
import { membersLabel, milesLabel } from '@/lib/format'
import { LOCAL_STATUS } from '@/lib/kinds'
import { groupPath, NEARBY_MILES, profilePath } from '@/lib/links'
import { Initials, StandingStamp } from './person'
import { JoinTeam } from './team-card'
import { button, ExternalMark, textLink } from './ui'

// The map's panel (the vault's task "add a events and groups map", merged spec 3): what
// `getMap` returns for the selection, as plain lists with working links. An area: its numbers,
// for the US "Near you" first, its events, local groups, the areas below it, the people in it.
// A point: its card, the numbers within 50 miles, the local groups and events there, the
// people nearest it. The prototype's foundation: every line is there, none is designed.

/** How many people a list shows before "Show all N" (merged spec 3). */
const FIRST = 8

const count = (value: number) => value.toLocaleString('en-US')

const signedUp = ({ signedUp: all, inHub }: Counts) =>
  `${count(all)} signed up · ${count(inHub)} in the hub`

/** The numbers around a point: "14 signed up within 50 miles · 4 in the hub". */
const signedUpNear = ({ signedUp: all, inHub }: Counts) =>
  `${count(all)} signed up within ${NEARBY_MILES} miles · ${count(inHub)} in the hub`

const groupsLabel = (count: number) => (count === 1 ? '1 local group' : `${count} local groups`)

/**
 * Miles as a row says them: from the viewer's own ZIP code "34 mi from you", as on People; from
 * another point "35 mi".
 */
function miles(value: number | null, fromYou: boolean): string | null {
  if (value === null) return null
  return fromYou ? milesLabel(value) : `${count(Math.max(1, Math.round(value)))} mi`
}

function Part({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-4" data-testid={testId}>
      <h2 className="mb-2 text-sm font-extrabold tracking-[0.07em] uppercase">{title}</h2>
      {children}
    </section>
  )
}

const facts = (parts: (string | null | false)[]) => parts.filter(Boolean).join(' · ')

function EventRow({
  event,
  fromYou,
  link,
}: {
  event: MapEvent
  fromYou: boolean
  link: (path: string) => string
}) {
  return (
    <li className="flex flex-col gap-0.5" data-testid="map-event">
      <span className="font-bold">
        {event.path ? (
          <Link href={link(event.path)} className="hover:underline">
            {event.title}
          </Link>
        ) : (
          event.title
        )}
      </span>
      <span className="text-sm text-muted">
        {facts([
          `${event.day}, ${event.time}`,
          event.online ? 'Online' : event.venue,
          miles(event.miles, fromYou),
        ])}
      </span>
      <a
        href={event.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${textLink} self-start text-sm`}
        data-testid="rsvp"
      >
        RSVP on Luma
        <ExternalMark />
      </a>
    </li>
  )
}

/** A local group: its view of the map, its status, miles and members, and Join or its page. */
function GroupRow({
  group,
  fromYou,
  link,
  line = false,
}: {
  group: MapGroup
  fromYou: boolean
  link: (path: string) => string
  line?: boolean
}) {
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
      data-testid="map-group"
    >
      <div className="flex min-w-0 flex-1 basis-[200px] flex-col gap-0.5">
        <Link href={link(group.path)} className="font-bold hover:underline">
          {group.name}
        </Link>
        <span className="text-sm text-muted">
          {facts([
            group.kind === 'national_team' ? null : LOCAL_STATUS[group.kind],
            group.place,
            miles(group.miles, fromYou),
            membersLabel(group.size),
          ])}
        </span>
        {line && group.line && <span className="text-sm">{group.line}</span>}
      </div>
      {group.way ? (
        <JoinTeam team={group} className={button.secondary} />
      ) : (
        <Link href={groupPath(group)} className={`${textLink} text-sm`} data-testid="group-page">
          {group.name}
        </Link>
      )}
    </li>
  )
}

function PersonRow({ person, fromYou }: { person: MapPerson; fromYou: boolean }) {
  return (
    <li className="relative flex items-center gap-3 py-1.5" data-testid="map-person">
      <Initials name={person.name} className="size-8 text-xs" />
      <div className="flex min-w-0 flex-col">
        <span className="flex flex-wrap items-center gap-x-2">
          <Link
            href={profilePath(person.id)}
            className="font-bold after:absolute after:inset-0 hover:underline"
          >
            {person.name}
          </Link>
          <StandingStamp person={person} />
        </span>
        <span className="text-sm text-muted">
          {facts([person.town, miles(person.miles, fromYou)])}
        </span>
      </div>
    </li>
  )
}

/** The people of a panel: the first 8, then "Show all N" (the page's address with `people=all`). */
function People({
  people,
  fromYou,
  all,
  showAll,
}: {
  people: MapPerson[]
  fromYou: boolean
  all: boolean
  showAll: string
}) {
  const shown = all ? people : people.slice(0, FIRST)
  return (
    <Part title="People" testId="map-people">
      {people.length > 0 ? (
        <ul className="flex flex-col">
          {shown.map((person) => (
            <PersonRow key={person.id} person={person} fromYou={fromYou} />
          ))}
        </ul>
      ) : (
        <p className="text-muted">Nobody else in the hub here yet.</p>
      )}
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {shown.length < people.length && (
          <Link href={showAll} scroll={false} className={textLink} data-testid="show-all">
            Show all {people.length}
          </Link>
        )}
        <Link href="/people" className={textLink} data-testid="all-people">
          All people
        </Link>
      </p>
    </Part>
  )
}

function AreaRows({ rows, link }: { rows: AreaRow[]; link: (path: string) => string }) {
  return (
    <ul className="flex flex-col gap-1 text-[15px]">
      {rows.map((row) => (
        <li key={row.code} className="flex justify-between gap-3" data-testid="map-area">
          <Link href={link(row.path)} className="hover:underline">
            {row.name}
          </Link>
          <span className="text-muted">
            {row.signedUp} · {row.inHub}
          </span>
        </li>
      ))}
    </ul>
  )
}

const CREATE = (
  <Link href="/teams/new" className={button.primary} data-testid="create-community">
    Create your local group
  </Link>
)

/** "Near you", first in the US's panel: what is within 50 miles of the viewer's own ZIP code. */
function NearYou({ map, link }: { map: MapData; link: (path: string) => string }) {
  const { you } = map
  if (!you) {
    return (
      <Part title="Near you" testId="near-you">
        <Link href="/me/edit" className={textLink} data-testid="add-zip">
          Add your ZIP code
        </Link>
      </Part>
    )
  }
  return (
    <Part title="Near you" testId="near-you">
      <p className="font-bold">
        <Link href={link(you.path)} className="hover:underline" data-testid="you">
          {you.town ?? 'Your ZIP code'}
        </Link>
      </p>
      <p className="text-sm text-muted" data-testid="near-counts">
        {signedUpNear(you.near)}
      </p>
      {you.group ? (
        <ul className="mt-3">
          <GroupRow group={you.group} fromYou link={link} />
        </ul>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p data-testid="none-nearby">No local group within {NEARBY_MILES} miles.</p>
          {map.canCreate && CREATE}
        </div>
      )}
    </Part>
  )
}

/** A point's card: a place its town; a group and an event what they are, with their action. */
function PointCard({ panel, link }: { panel: PointPanel; link: (path: string) => string }) {
  if (panel.group) {
    return (
      <ul>
        <GroupRow group={panel.group} fromYou link={link} line />
      </ul>
    )
  }
  if (panel.event) {
    return (
      <ul>
        <EventRow event={panel.event} fromYou link={link} />
      </ul>
    )
  }
  return null
}

/**
 * `link` as the map's; `all`: every person, not the first 8; `showAll`: the address that
 * shows them all.
 */
export function MapPanel({
  map,
  link,
  all,
  showAll,
}: {
  map: MapData
  link: (path: string) => string
  all: boolean
  showAll: string
}) {
  const { panel } = map
  // Miles are from the viewer's own ZIP code in an area's lists and in their own point's.
  const fromYou = panel.kind === 'area' || panel.of === 'you'
  const none = <p className="text-muted">None.</p>
  return (
    <div className="flex flex-col gap-4" data-testid="map-panel">
      <header>
        {map.crumbs.length > 0 && (
          <p className="mb-1 text-sm text-muted" data-testid="crumbs">
            {map.crumbs.map((crumb) => (
              <span key={crumb.path}>
                <Link href={link(crumb.path)} className="hover:underline">
                  {crumb.name}
                </Link>
                {' › '}
              </span>
            ))}
          </p>
        )}
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em]">
          {panel.name}
        </h1>
        <p className="mt-1 text-muted" data-testid="counts">
          {panel.kind === 'area'
            ? `${signedUp(panel.counts)} · ${groupsLabel(panel.counts.groups)}`
            : signedUpNear(panel.near)}
        </p>
      </header>

      {panel.kind === 'area' ? (
        <>
          {map.selection.kind === 'us' && <NearYou map={map} link={link} />}
          <Part title="Events" testId="map-events-list">
            {panel.events.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {panel.events.map((event) => (
                  <EventRow key={event.id} event={event} fromYou={fromYou} link={link} />
                ))}
              </ul>
            ) : (
              none
            )}
          </Part>
          <Part title="Local groups" testId="map-groups-list">
            {panel.groups.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {panel.groups.map((group) => (
                  <GroupRow key={group.slug} group={group} fromYou={fromYou} link={link} />
                ))}
              </ul>
            ) : (
              none
            )}
          </Part>
          {panel.below && (
            <Part title={panel.below.title} testId="map-below">
              <AreaRows rows={panel.below.rows} link={link} />
            </Part>
          )}
        </>
      ) : (
        <>
          <PointCard panel={panel} link={link} />
          <Part title="Local groups" testId="map-groups-list">
            {panel.groups.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {panel.groups.map((group) => (
                  <GroupRow key={group.slug} group={group} fromYou={fromYou} link={link} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p data-testid="none-nearby">No local group within {NEARBY_MILES} miles.</p>
                {panel.of === 'you' && map.canCreate && CREATE}
              </div>
            )}
          </Part>
          <Part title="Events" testId="map-events-list">
            {panel.events.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {panel.events.map((event) => (
                  <EventRow key={event.id} event={event} fromYou={fromYou} link={link} />
                ))}
              </ul>
            ) : panel.nearestEvent ? (
              <>
                <p className="mb-2 text-muted" data-testid="nearest-event">
                  None within {NEARBY_MILES} miles. Nearest:
                </p>
                <ul>
                  <EventRow event={panel.nearestEvent} fromYou={fromYou} link={link} />
                </ul>
              </>
            ) : (
              none
            )}
          </Part>
        </>
      )}
      <People people={panel.people} fromYou={fromYou} all={all} showAll={showAll} />
    </div>
  )
}
