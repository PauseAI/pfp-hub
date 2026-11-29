import Link from 'next/link'
import type { ReactNode } from 'react'
import type { Counts, Dot, MapData, MapEvent, MapGroup, MapPerson, PointPanel } from '@/data/map'
import { membersLabel, milesLabel } from '@/lib/format'
import { LOCAL_STATUS } from '@/lib/kinds'
import { groupPath, NEARBY_MILES, profilePath } from '@/lib/links'
import { Icon } from './icon'
import { Initials, StandingStamp } from './person'
import { JoinTeam, RoleBadge } from './team-card'
import { button, ExternalMark, textLink } from './ui'

// The map's panel (the vault's task "add a events and groups map", merged spec 3): what
// `getMap` returns for the selection, as a dashboard: the selection's name and numbers, then
// what a member can do there (a local group to join or to create, an event to go to), then who
// is there, then the areas and towns below it. Right of the map on a desktop, below it on a
// phone, where its lists are also the way to what is too small to tap on the map. Each list
// shows its first few rows and folds the rest; a list without rows is one quiet line.

/** How many people a list shows before "Show all N" (merged spec 3). */
const FIRST = 8
/** How many events or local groups a list shows before its fold. */
const FEW = 3
/** How many states, districts or towns a list shows before its fold. */
const TOP = 6

const count = (value: number) => value.toLocaleString('en-US')

const signedUpNear = ({ signedUp: all, inHub }: Counts) =>
  `${count(all)} signed up within ${NEARBY_MILES} miles · ${count(inHub)} in the hub`

/**
 * Miles as a row says them: from the viewer's own ZIP code "34 mi from you", as on People; from
 * another point "35 mi".
 */
function miles(value: number | null, fromYou: boolean): string | null {
  if (value === null) return null
  return fromYou ? milesLabel(value) : `${count(Math.max(1, Math.round(value)))} mi`
}

const facts = (parts: (string | null | false)[]) => parts.filter(Boolean).join(' · ')

type To = (path: string) => string

function Part({
  title,
  aside,
  testId,
  children,
}: {
  title: string
  aside?: ReactNode
  testId: string
  children: ReactNode
}) {
  return (
    <section className="border-t border-line pt-5" data-testid={testId}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-extrabold tracking-[0.08em] uppercase">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Where a list has nothing: one quiet line, without a title. */
function Quiet({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <p className="border-t border-line pt-4 text-[15px] text-muted" data-testid={testId}>
      {children}
    </p>
  )
}

/** The rest of a list, folded: "37 more". */
function More({ rest, children }: { rest: number; children: ReactNode }) {
  if (rest <= 0) return null
  return (
    <details className="group/more">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 py-2 text-sm font-semibold hover:text-blue [&::-webkit-details-marker]:hidden">
        <Icon name="down" className="group-open/more:rotate-180" />
        {count(rest)} more
      </summary>
      {children}
    </details>
  )
}

/** A number of the dashboard with what it counts below it. */
function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col">
      <dd className="text-[26px] leading-none font-black tracking-[-0.02em]">{count(value)}</dd>
      <dt className="mt-1 text-[13px] leading-tight text-muted">{label}</dt>
    </div>
  )
}

/**
 * An event's day as its flag on the map says it: "Dec 5", without the weekday, and without the
 * year that the day of one in another year has ("Sat, Jan 9, 2027"): the flag and the panel's
 * box of the day are as wide as a month and a day.
 */
export const flagDay = (day: string) => day.split(', ')[1] ?? day

/** A venue's first words: "Union Square Park" of its whole address. */
const venueName = (venue: string) => venue.split(', ')[0]

/** The map's mark of an event, in a list: its day on blue; an online one's is hollow. */
function EventDay({ event }: { event: MapEvent }) {
  return (
    <span
      className={`mt-0.5 w-[52px] flex-none self-start rounded-tag border-[1.5px] border-blue py-[3px] text-center text-[11px] leading-[1.3] font-extrabold whitespace-nowrap ${
        event.online ? 'text-blue' : 'bg-blue text-paper'
      }`}
      aria-hidden="true"
    >
      {flagDay(event.day)}
    </span>
  )
}

function EventRow({ event, fromYou, to }: { event: MapEvent; fromYou: boolean; to: To }) {
  return (
    <li className="flex gap-3" data-testid="map-event">
      <EventDay event={event} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="leading-snug font-bold">
          {event.path ? (
            <Link href={to(event.path)} className="hover:underline">
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </span>
        <span className="text-sm text-muted">
          {facts([
            `${event.day}, ${event.time}`,
            event.online ? 'Online' : event.venue && venueName(event.venue),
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
      </div>
    </li>
  )
}

/** The map's mark of a local group, in a list: a red square, hollow while it is forming. */
function GroupMark({ group }: { group: MapGroup }) {
  return (
    <span
      className={`mt-[5px] size-[11px] flex-none rounded-[3px] border-2 border-red ${
        group.kind === 'local_community' ? '' : 'bg-red'
      }`}
      aria-hidden="true"
    />
  )
}

/** What a local group is: "Forming · Bloomington, MN · 1 mi from you · 3 members". */
const groupFacts = (group: MapGroup, fromYou: boolean) =>
  facts([
    group.kind === 'national_team' ? null : LOCAL_STATUS[group.kind],
    group.place,
    miles(group.miles, fromYou),
    membersLabel(group.size),
  ])

/**
 * A local group in a list: its view of the map, its status, miles and members, and Join, or
 * what the viewer is in it. `main`: its Join is the page's main action (Near you).
 */
function GroupRow({
  group,
  fromYou,
  to,
  main = false,
}: {
  group: MapGroup
  fromYou: boolean
  to: To
  main?: boolean
}) {
  return (
    <li className="flex items-start gap-3" data-testid="map-group">
      <GroupMark group={group} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link href={to(group.path)} className="leading-snug font-bold hover:underline">
          {group.name}
        </Link>
        <span className="text-sm text-muted">{groupFacts(group, fromYou)}</span>
        {!group.way && group.role && (
          <span className="mt-1 self-start">
            <RoleBadge role={group.role} />
          </span>
        )}
      </div>
      {group.way && (
        <JoinTeam
          team={group}
          className={main ? `${button.primary} min-w-0!` : `${button.tool} min-w-0! px-4`}
        />
      )}
    </li>
  )
}

function Groups({ groups, fromYou, to }: { groups: MapGroup[]; fromYou: boolean; to: To }) {
  const rows = (list: MapGroup[]) =>
    list.map((group) => <GroupRow key={group.slug} group={group} fromYou={fromYou} to={to} />)
  return (
    <>
      <ul className="flex flex-col gap-3.5">{rows(groups.slice(0, FEW))}</ul>
      <More rest={groups.length - FEW}>
        <ul className="mt-1.5 flex flex-col gap-3.5">{rows(groups.slice(FEW))}</ul>
      </More>
    </>
  )
}

function Events({ events, fromYou, to }: { events: MapEvent[]; fromYou: boolean; to: To }) {
  const rows = (list: MapEvent[]) =>
    list.map((event) => <EventRow key={event.id} event={event} fromYou={fromYou} to={to} />)
  return (
    <>
      <ul className="flex flex-col gap-3.5">{rows(events.slice(0, FEW))}</ul>
      <More rest={events.length - FEW}>
        <ul className="mt-1.5 flex flex-col gap-3.5">{rows(events.slice(FEW))}</ul>
      </More>
    </>
  )
}

function PersonRow({ person, fromYou }: { person: MapPerson; fromYou: boolean }) {
  return (
    <li
      className="relative -mx-2 flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-paper-2"
      data-testid="map-person"
    >
      <Initials name={person.name} className="size-8 text-xs" />
      <div className="flex min-w-0 flex-col">
        <span className="flex flex-wrap items-center gap-x-2">
          <Link href={profilePath(person.id)} className="font-bold after:absolute after:inset-0">
            {person.name}
          </Link>
          <StandingStamp person={person} />
        </span>
        {person.town && (
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="pin" className="flex-none text-blue" />
            {facts([person.town, miles(person.miles, fromYou)])}
          </span>
        )}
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
  const allPeople = (
    <Link href="/people" className={`${textLink} text-sm`} data-testid="all-people">
      All people
    </Link>
  )
  if (people.length === 0) {
    return <Quiet testId="map-people">Nobody else in the hub here yet. {allPeople}</Quiet>
  }
  return (
    <Part title="People" aside={allPeople} testId="map-people">
      <ul className="flex flex-col">
        {shown.map((person) => (
          <PersonRow key={person.id} person={person} fromYou={fromYou} />
        ))}
      </ul>
      {shown.length < people.length && (
        <Link
          href={showAll}
          scroll={false}
          className={`${textLink} mt-2 inline-block text-sm`}
          data-testid="show-all"
        >
          Show all {count(people.length)}
        </Link>
      )}
    </Part>
  )
}

type Row = Counts & { name: string; path: string }

/** What the two numbers of a row are: the heads of their columns. */
const HEADS = (
  <span className="flex text-xs text-muted" aria-hidden="true">
    <span className="w-[76px] text-right">Signed up</span>
    <span className="w-[76px] text-right">In the hub</span>
  </span>
)

/**
 * States, districts or towns by count, each a link to its own view, with how many signed up
 * and how many of them are in the hub: the first few, the rest that have somebody folded, and
 * those that have nobody as names alone.
 */
function Areas({
  title,
  rows,
  to,
  testId,
}: {
  title: string
  rows: Row[]
  to: To
  testId: string
}) {
  const [some, none] = [rows.filter((row) => row.signedUp > 0), rows.filter((row) => !row.signedUp)]
  const list = (part: Row[]) => (
    <ul className="flex flex-col text-[15px]">
      {part.map((row) => (
        <li key={row.path} data-testid="map-area">
          <Link
            href={to(row.path)}
            className="-mx-2 flex items-center justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-paper-2"
          >
            <span className="min-w-0 font-semibold">{row.name}</span>
            <span className="flex flex-none">
              <span className="w-[76px] text-right">
                <span className="sr-only">Signed up: </span>
                {count(row.signedUp)}
              </span>
              <span className="w-[76px] text-right text-muted">
                <span className="sr-only">In the hub: </span>
                {count(row.inHub)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
  const nobody = none.length > 0 && (
    <span data-testid="map-areas-empty">
      Nobody yet:{' '}
      {none.map((row, index) => (
        <span key={row.path}>
          {index > 0 && ', '}
          <Link href={to(row.path)} className="hover:text-ink hover:underline">
            {row.name}
          </Link>
        </span>
      ))}
    </span>
  )
  if (some.length === 0) return <Quiet testId={testId}>{nobody}</Quiet>
  return (
    <Part title={title} aside={HEADS} testId={testId}>
      {list(some.slice(0, TOP))}
      <More rest={rows.length - Math.min(TOP, some.length)}>
        {list(some.slice(TOP))}
        {nobody && <p className="py-1.5 text-sm leading-relaxed text-muted">{nobody}</p>}
      </More>
    </Part>
  )
}

const CREATE = (
  <Link href="/teams/new" className={button.primary} data-testid="create-community">
    Create your local group
  </Link>
)

/**
 * "Near you", first in the US's panel: what is within 50 miles of the viewer's own ZIP code,
 * and the page's main action: Join of the nearest local group, or "Create your local group".
 */
function NearYou({ map, to }: { map: MapData; to: To }) {
  const { you } = map
  // As a callout of the hub pairs them: a blue title where a red action stands below it.
  const acts = you ? (you.group ? Boolean(you.group.way) : map.canCreate) : true
  const blue = acts ? 'text-blue' : ''
  return (
    <section className="rounded-box border border-line bg-paper-2 p-4" data-testid="near-you">
      <h2 className={`text-[13px] font-extrabold tracking-[0.08em] uppercase ${blue}`}>Near you</h2>
      {you ? (
        <>
          <p className={`mt-1.5 text-xl leading-tight font-extrabold tracking-[-0.02em] ${blue}`}>
            <Link
              href={to(you.path)}
              className="inline-flex items-center gap-1.5 hover:underline"
              data-testid="you"
            >
              {you.town ?? 'Your ZIP code'}
              <Icon name="right" className="text-base text-red" />
            </Link>
          </p>
          <p className="mt-0.5 text-sm text-muted" data-testid="near-counts">
            {signedUpNear(you.near)}
          </p>
          {you.group ? (
            <ul className="mt-3.5 border-t border-line pt-3.5">
              <GroupRow group={you.group} fromYou to={to} main />
            </ul>
          ) : (
            <div className="mt-3.5 flex flex-col items-start gap-3 border-t border-line pt-3.5">
              <p className={acts ? 'font-bold text-blue' : ''} data-testid="none-nearby">
                No local group within {NEARBY_MILES} miles.
              </p>
              {map.canCreate && CREATE}
            </div>
          )}
        </>
      ) : (
        <Link href="/me/edit" className={`${button.primary} mt-3`} data-testid="add-zip">
          Add your ZIP code
        </Link>
      )}
    </section>
  )
}

/** A point's own facts and action, below its name: a local group's, an event's. */
function PointCard({ panel }: { panel: PointPanel }) {
  const { group, event } = panel
  if (group) {
    return (
      <div className="mt-2 flex flex-col items-start gap-3" data-testid="point-card">
        <p className="flex items-start gap-2.5 text-[15px] text-muted">
          <GroupMark group={group} />
          {groupFacts(group, true)}
        </p>
        {group.line && <p className="text-[15px]">{group.line}</p>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {group.way ? (
            <JoinTeam team={group} className={`${button.primary} min-w-0!`} />
          ) : (
            <RoleBadge role={group.role} />
          )}
          <Link
            href={groupPath(group)}
            className={`${textLink} inline-flex items-center gap-1.5`}
            data-testid="group-page"
          >
            Group page <Icon name="right" className="text-red" />
          </Link>
        </div>
      </div>
    )
  }
  if (event) {
    return (
      <div className="mt-2 flex flex-col items-start gap-3" data-testid="point-card">
        <p className="text-[15px] text-muted">
          <span className="font-bold text-blue">
            {event.day}, {event.time}
          </span>
          <br />
          {facts([event.venue, miles(event.miles, true)])}
        </p>
        <a
          href={event.url}
          target="_blank"
          rel="noopener noreferrer"
          className={button.primary}
          data-testid="rsvp"
        >
          RSVP on Luma
          <Icon name="external" />
        </a>
      </div>
    )
  }
  return null
}

/** Around a point the towns are of several states: "Newark, NJ". */
const withState = (dots: Dot[]): Row[] =>
  dots.map((dot) => ({ ...dot, name: `${dot.name}, ${dot.state}` }))

/**
 * `to` makes a view's path the address to link (the page's switch between dots and shading
 * rides along); `all`: every person, not the first 8; `showAll`: the address that shows them
 * all.
 */
export function MapPanel({
  map,
  to,
  all,
  showAll,
}: {
  map: MapData
  to: To
  all: boolean
  showAll: string
}) {
  const { panel } = map
  // Miles are from the viewer's own ZIP code in an area's lists and in their own point's.
  const fromYou = panel.kind === 'area' || panel.of === 'you'
  const people = <People people={panel.people} fromYou={fromYou} all={all} showAll={showAll} />
  return (
    <aside
      className="flex w-full flex-none flex-col gap-5 border-line bg-paper px-4 pt-5 pb-8 sm:px-6 lg:w-[392px] lg:border-l"
      data-testid="map-panel"
    >
      <header>
        {map.crumbs.length > 0 && (
          <p className="mb-1.5 text-sm text-muted" data-testid="crumbs">
            {map.crumbs.map((crumb) => (
              <span key={crumb.path}>
                <Link href={to(crumb.path)} className="hover:text-ink hover:underline">
                  {crumb.name}
                </Link>
                {' › '}
              </span>
            ))}
          </p>
        )}
        <h1 className="text-[28px] leading-[1.1] font-black tracking-[-0.03em]">{panel.name}</h1>
        {panel.kind === 'point' && <PointCard panel={panel} />}
        <dl className="mt-4 flex gap-7" data-testid="counts">
          {panel.kind === 'area' ? (
            <>
              <Stat value={panel.counts.signedUp} label="signed up" />
              <Stat value={panel.counts.inHub} label="in the hub" />
              <Stat
                value={panel.counts.groups}
                label={panel.counts.groups === 1 ? 'local group' : 'local groups'}
              />
            </>
          ) : (
            <>
              <Stat value={panel.near.signedUp} label={`signed up within ${NEARBY_MILES} miles`} />
              <Stat value={panel.near.inHub} label="in the hub" />
            </>
          )}
        </dl>
      </header>

      {panel.kind === 'area' ? (
        <>
          {map.selection.kind === 'us' && <NearYou map={map} to={to} />}
          {panel.events.length > 0 && (
            <Part title="Events" testId="map-events-list">
              <Events events={panel.events} fromYou={fromYou} to={to} />
            </Part>
          )}
          {panel.groups.length > 0 && (
            <Part title="Local groups" testId="map-groups-list">
              <Groups groups={panel.groups} fromYou={fromYou} to={to} />
            </Part>
          )}
          {panel.events.length + panel.groups.length === 0 ? (
            <Quiet testId="map-nothing">No events or local groups here yet.</Quiet>
          ) : panel.events.length === 0 ? (
            <Quiet testId="map-nothing">No events here yet.</Quiet>
          ) : (
            panel.groups.length === 0 && (
              <Quiet testId="map-nothing">No local group here yet.</Quiet>
            )
          )}
          {people}
          {panel.towns && panel.towns.length > 0 && (
            <Areas title="Towns" rows={panel.towns} to={to} testId="map-towns-list" />
          )}
          {panel.below && (
            <Areas title={panel.below.title} rows={panel.below.rows} to={to} testId="map-below" />
          )}
        </>
      ) : (
        <>
          {panel.groups.length > 0 ? (
            <Part title="Local groups" testId="map-groups-list">
              <Groups groups={panel.groups} fromYou={fromYou} to={to} />
            </Part>
          ) : panel.of === 'you' && map.canCreate ? (
            <section
              className="flex flex-col items-start gap-3 rounded-box border border-line bg-paper-2 p-4"
              data-testid="map-groups-list"
            >
              <p
                className="text-lg leading-tight font-extrabold tracking-[-0.01em] text-blue"
                data-testid="none-nearby"
              >
                No local group within {NEARBY_MILES} miles.
              </p>
              {CREATE}
            </section>
          ) : (
            <Quiet testId="map-groups-list">
              <span data-testid="none-nearby">
                No {panel.group && 'other '}local group within {NEARBY_MILES} miles.
              </span>
            </Quiet>
          )}
          {panel.events.length > 0 ? (
            <Part title="Events" testId="map-events-list">
              <Events events={panel.events} fromYou={fromYou} to={to} />
            </Part>
          ) : panel.nearestEvent ? (
            <Part title="Events" testId="map-events-list">
              <p className="mb-2.5 text-[15px] text-muted" data-testid="nearest-event">
                None within {NEARBY_MILES} miles. Nearest:
              </p>
              <ul>
                <EventRow event={panel.nearestEvent} fromYou={fromYou} to={to} />
              </ul>
            </Part>
          ) : (
            <Quiet testId="map-events-list">No {panel.event && 'other '}events yet.</Quiet>
          )}
          {people}
          {panel.towns.length > 0 && (
            <Areas title="Towns" rows={withState(panel.towns)} to={to} testId="map-towns-list" />
          )}
        </>
      )}
    </aside>
  )
}
