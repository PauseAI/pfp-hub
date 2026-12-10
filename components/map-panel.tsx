import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import type { Counts, Dot, MapData, MapEvent, MapGroup, MapPerson, PointPanel } from '@/data/map'
import { membersLabel, milesLabel } from '@/lib/format'
import { TEAM_KINDS } from '@/lib/kinds'
import { dmPath, groupPath, NEARBY_MILES, profilePath } from '@/lib/links'
import { AT_LEAST, filters, matched, sift, SHOWN, type PeopleFilter } from '@/lib/people-filter'
import { INTERESTS, type Interest } from '@/lib/profile'
import { FilterForm, FilterMenu, TypedFilter } from './filter-form'
import { Icon } from './icon'
import { PanelFrame, PanelTitle, PeopleRows } from './map-arrival'
import { Initials, StandingStamp } from './person'
import { AccessBadge, JoinTeam } from './team-card'
import { button, ExternalMark, textLink } from './ui'

// The map's panel (the vault's task "add a events and groups map", Spec, The panel and People):
// what `getMap` returns for the selection, as a dashboard: the selection's name and its
// members, with how many more are on the newsletter below them, smaller, for an admin; then
// the local groups, the events and the people there, then the areas and towns below it by
// members. The whole US has one row
// before them, "See what's near you", which opens the viewer's own view; "Start a local
// circle" stands in that view alone, where no local group lies within `NEARBY_MILES`. Right of the
// map on a desktop, below it on a phone, where its lists are also the way to what is too small
// to tap on the map. Each list shows its first few rows and folds the rest (the people: 50 more
// at a time); a list without rows is one quiet line.

/** How many events or local groups a list shows before its fold. */
const FEW = 3
/** How many states, districts or towns a list shows before its fold. */
const TOP = 6

const count = (value: number) => value.toLocaleString('en-US')

/**
 * Miles as a row says them: from the viewer's own ZIP code "35 mi from you", from another point
 * "35 mi". A person's are in steps of 5 either way (data/map.ts); a local group's and an
 * event's are whole miles, their spots being public.
 */
function miles(value: number | null, fromYou: boolean): string | null {
  if (value === null) return null
  return fromYou ? milesLabel(value) : `${count(Math.max(1, Math.round(value)))} mi`
}

const facts = (parts: (string | null | false)[]) => parts.filter(Boolean).join(' · ')

/** A list's title of both kinds of local team (since 2026-12-01; before, "Local groups"). */
const GROUPS = 'Local groups and circles'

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
      <div className="mb-2 flex items-center justify-between gap-3">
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

/**
 * A number of the dashboard with what it counts below it: in a list of terms, the term (what it
 * counts) comes first, so it is drawn in reverse.
 */
function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1 text-[13px] leading-tight text-muted">{label}</dt>
      <dd className="text-[26px] leading-none font-black tracking-[-0.02em]">{count(value)}</dd>
    </div>
  )
}

/**
 * An area's or a ring's numbers: its members, large, and how many more are on the newsletter
 * below them, smaller: the one place that says it (Spec, Terms, 2, as amended on 2026-11-30:
 * "58 more on our newsletter", where it said "113 signed up", the members among them), where
 * `getMap` gives it: to an admin alone (rule 54, since 2026-12-01).
 */
function Numbers({ counts, of, children }: { counts: Counts; of: string; children?: ReactNode }) {
  return (
    <>
      <dl className="mt-4 flex gap-7" data-testid="counts">
        <Stat
          value={counts.members}
          label={`${counts.members === 1 ? 'member' : 'members'}${of}`}
        />
        {children}
      </dl>
      {counts.newsletter !== undefined && (
        <p className="mt-2.5 text-[13px] text-muted" data-testid="newsletter">
          {count(counts.newsletter)} more on our newsletter
        </p>
      )}
    </>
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
            // One off the map (abroad) has no view of its own to say where it is: all of it.
            event.online
              ? 'Online'
              : event.venue && (event.path ? venueName(event.venue) : event.venue),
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

/** The map's mark of a local group, in a list: a red square, hollow for a local circle. */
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

/** What a local team is: "Local circle · Bloomington, MN · 1 mi from you · 3 members". */
const groupFacts = (group: MapGroup, fromYou: boolean) =>
  facts([
    TEAM_KINDS[group.kind],
    group.place,
    miles(group.miles, fromYou),
    membersLabel(group.size),
  ])

/**
 * A local group or circle in a list: its view of the map, its kind, miles and
 * members, and Join, or what the viewer is in it.
 */
function GroupRow({ group, fromYou, to }: { group: MapGroup; fromYou: boolean; to: To }) {
  return (
    <li className="flex items-start gap-3" data-testid="map-group">
      <GroupMark group={group} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link href={to(group.path)} className="leading-snug font-bold hover:underline">
          {group.name}
        </Link>
        <span className="text-sm text-muted">{groupFacts(group, fromYou)}</span>
        {!group.way && group.access && (
          <span className="mt-1 self-start">
            <AccessBadge access={group.access} />
          </span>
        )}
      </div>
      {group.way && <JoinTeam team={group} className={`${button.tool} min-w-0! px-4`} />}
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

/**
 * A person of the list: their initials, name, standing and town with their miles, all of it a
 * link to their profile; and with messaging "Message", the DM with them, where they have it
 * too (the vault's project ",implement messaging in the hub", Spec 31; its prototype's Spec 16,
 * screen 22: the list that stood on People), its icon alone, as in a list of members: the
 * panel's row is narrow (its Uncertain choice 18 has the word on People). `picks`: which of the
 * interests picked they have, in a line below the town ("Writing · Video"), where two or more
 * are picked (the vault's item "show close matches in the map's people filter").
 */
function PersonRow({
  person,
  fromYou,
  picks,
}: {
  person: MapPerson
  fromYou: boolean
  picks: Interest[] | null
}) {
  // Their own miles from themself say nothing.
  const far = person.you && fromYou ? null : miles(person.miles, fromYou)
  return (
    <li
      className="relative -mx-2 flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-paper-2"
      data-testid="map-person"
    >
      <Initials name={person.name} className="size-8 text-xs" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-x-2">
          <Link
            href={profilePath(person.id)}
            className="font-bold after:absolute after:inset-0"
            data-testid="map-person-name"
          >
            {person.name}
          </Link>
          {person.you && (
            <span
              className="rounded-tag bg-ink px-1.5 text-[11px] leading-[1.5] font-extrabold text-paper"
              data-testid="you-row"
            >
              You
            </span>
          )}
          <StandingStamp person={person} />
        </span>
        {person.town && (
          <span className="flex items-center gap-1.5 text-sm text-muted">
            <Icon name="pin" className="flex-none text-blue" />
            {facts([person.town, far])}
          </span>
        )}
        {picks && (
          <span className="text-sm text-muted" data-testid="picks">
            {picks.map((key, at) => (
              <Fragment key={key}>
                {at > 0 && ' · '}
                <span className="whitespace-nowrap">{INTERESTS[key]}</span>
              </Fragment>
            ))}
          </span>
        )}
      </div>
      {person.messaging && (
        <Link
          href={dmPath(person.id)}
          className="relative grid size-10 flex-none place-items-center rounded-full text-lg text-blue hover:bg-blue-tint"
          aria-label={`Message ${person.name}`}
          title={`Message ${person.name}`}
          data-testid="message-person"
        >
          <Icon name="message" />
        </Link>
      )}
    </li>
  )
}

/** What a filter looks like closed: a small field with its arrow. */
const FIELD =
  'flex h-8 items-center gap-1.5 input-box px-2.5 text-[13px] font-semibold whitespace-nowrap hover:border-ink'

/** The id of the form of the people's filters, whose field of the name stands below its row. */
const FILTERS = 'people-filters'

/**
 * The two filters of the people (Spec, People, 3), as two drop-downs in one row: the interests,
 * of which whoever shows has at least one picked (`sift`), and the hours a week, at least so
 * many. A form that sends itself on every change to the view's own address (`FilterForm`), so
 * the filters stay in the address, and with them the switch (`shading`); without a script, its
 * button. Its third filter, the name, is the field below the row (`People`).
 */
function Filters({
  here,
  shading,
  filter,
}: {
  here: string
  shading: boolean
  filter: PeopleFilter
}) {
  return (
    <FilterForm
      id={FILTERS}
      action={here}
      className="relative flex flex-wrap items-center justify-end gap-2"
      testId="people-filters"
    >
      {shading && <input type="hidden" name="shade" value="1" />}
      <FilterMenu
        className={FIELD}
        testId="filter-interests"
        summary={
          <>
            Interests
            {filter.interests.length > 0 && (
              <span className="rounded-full bg-ink px-1.5 text-[11px] leading-[1.5] text-paper">
                {filter.interests.length}
              </span>
            )}
            <Icon name="down" className="text-muted" />
          </>
        }
      >
        <ul className="flex flex-col">
          {Object.entries(INTERESTS).map(([key, label]) => (
            <li key={key}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-control px-2 py-1.5 text-sm hover:bg-paper-2">
                <input
                  type="checkbox"
                  name="interests"
                  value={key}
                  defaultChecked={(filter.interests as string[]).includes(key)}
                  className="size-4 flex-none accent-ink"
                />
                {label}
              </label>
            </li>
          ))}
        </ul>
      </FilterMenu>
      <select
        name="hours"
        defaultValue={filter.least}
        aria-label="Hours a week"
        className={`${FIELD} cursor-pointer pr-1.5`}
        data-testid="filter-hours"
      >
        {Object.entries(AT_LEAST).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      <noscript>
        <button className={`${button.tool} min-h-8! whitespace-nowrap`} data-testid="filter">
          Filter
        </button>
      </noscript>
    </FilterForm>
  )
}

/**
 * The people of a panel (Spec, People): the members of the area or the ring, the viewer among
 * them, of those the filters leave, whoever has more of the interests picked first (`sift`),
 * each with those of them they have where two or more are picked; the first 8, then 50 more
 * with each "Show 50 more"
 * (`showMore`: the page's address with so many, `people=58`), never more than `SHOWN.most`.
 * Above them the field of the name, as wide as the list (the vault's item "add a name search
 * to the map's people list"), which finds a name as the viewer reads it (`passes`).
 */
function People({
  people,
  fromYou,
  filter,
  filterForm,
  shown,
  showMore,
}: {
  people: MapPerson[]
  fromYou: boolean
  filter: PeopleFilter
  filterForm: ReactNode
  shown: number
  showMore: (people: number) => string
}) {
  if (people.length === 0) return <Quiet testId="map-people">No members here yet.</Quiet>
  const passing = sift(people, filter)
  const rest = passing.length - shown
  return (
    <Part title="People" aside={filterForm} testId="map-people">
      <TypedFilter
        form={FILTERS}
        name="name"
        label="Name"
        defaultValue={filter.name}
        testId="filter-name"
      />
      {passing.length === 0 && (
        <p className="py-1.5 text-[15px] text-muted" data-testid="nobody">
          {filters(filter) ? 'Nobody matches these filters.' : 'No members here yet.'}
        </p>
      )}
      <PeopleRows shown={shown} className="flex flex-col">
        {passing.slice(0, shown).map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            fromYou={fromYou}
            picks={filter.interests.length > 1 ? matched(person, filter) : null}
          />
        ))}
      </PeopleRows>
      {rest > 0 &&
        (shown < SHOWN.most ? (
          <Link
            href={showMore(Math.min(SHOWN.most, shown + SHOWN.more))}
            scroll={false}
            className={`${textLink} mt-2 inline-block text-sm`}
            data-testid="show-more"
          >
            Show {Math.min(SHOWN.more, SHOWN.most - shown, rest)} more
          </Link>
        ) : (
          <p className="mt-2 text-sm text-muted" data-testid="shown-most">
            The first {count(shown)} of {count(passing.length)}.
          </p>
        ))}
    </Part>
  )
}

type Row = { name: string; path: string; members: number }

/** What the number of a row is: the head of its column. */
const HEAD = (
  <span className="text-xs text-muted" aria-hidden="true">
    Members
  </span>
)

/**
 * States, districts or towns by their members, each a link to its own view: the first few,
 * the rest that have a member folded, and those that have none as names alone.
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
  const [some, none] = [rows.filter((row) => row.members > 0), rows.filter((row) => !row.members)]
  const list = (part: Row[]) => (
    <ul className="flex flex-col text-[15px]">
      {part.map((row) => (
        <li key={row.path} data-testid="map-area">
          <Link
            href={to(row.path)}
            className="-mx-2 flex items-center justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-paper-2"
          >
            <span className="min-w-0 font-semibold">{row.name}</span>
            <span className="flex-none">
              <span className="sr-only">Members: </span>
              {count(row.members)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
  const nobody = none.length > 0 && (
    <span data-testid="map-areas-empty">
      No members yet:{' '}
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
    <Part title={title} aside={HEAD} testId={testId}>
      {list(some.slice(0, TOP))}
      <More rest={rows.length - Math.min(TOP, some.length)}>
        {list(some.slice(TOP))}
        {nobody && <p className="py-1.5 text-sm leading-relaxed text-muted">{nobody}</p>}
      </More>
    </Part>
  )
}

/**
 * The one row the whole US has of the viewer's surroundings (Spec, The panel): "See what's
 * near you", which opens their own view; without a ZIP code, "Add your ZIP code" in its place;
 * and nothing for whoever has a ZIP code that is on no map (a territory's): they have one.
 */
function NearYou({ map, to }: { map: MapData; to: To }) {
  const { you } = map
  if (!you && !map.needsZip) return null
  return (
    <Link
      href={you ? to(you.path) : '/me/edit'}
      className="flex items-center justify-between gap-3 panel bg-paper-2 px-4 py-2.5 font-bold text-blue hover:border-blue"
      data-testid={you ? 'near-you' : 'add-zip'}
    >
      {you ? 'See what’s near you' : 'Add your ZIP code'}
      <Icon name="right" className="flex-none text-red" />
    </Link>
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
        {group.way ? (
          <JoinTeam team={group} className={`${button.primary} min-w-0!`} />
        ) : (
          <AccessBadge access={group.access} />
        )}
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

/** A view's name, as the panel's title says it. */
const titleOf = ({ panel }: MapData) =>
  panel.kind === 'point' && panel.of === 'you' ? 'Near you' : panel.name

/**
 * The way up, over the map's top: at its left, where one looks for it (Simon, 2026-11-30), the
 * crumbs, the views this one lies in, each a link, then its own name: "United States ›
 * Maryland › MD-8"; at its right "Zoom out", one view up, to the last of them, since the crumbs
 * alone did not say how to get out again (Matilda's feedback, 2026-12-09; one button, not a
 * +/- pair: the map has views, not zoom levels). Where both do not fit in a row, "Zoom out"
 * goes below, at the right. None in the US's, which lies in none. `to` as the panel's.
 */
export function MapCrumbs({ map, to }: { map: MapData; to: To }) {
  const up = map.crumbs.at(-1)
  if (!up) return null
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-[1] flex flex-wrap items-center gap-2">
      <nav
        aria-label="Breadcrumb"
        className="pointer-events-auto flex max-w-full min-w-0 items-center gap-1.5 panel px-3 py-1.5 text-sm whitespace-nowrap shadow-sm"
        data-testid="crumbs"
      >
        {map.crumbs.map((crumb) => (
          <Fragment key={crumb.path}>
            <Link href={to(crumb.path)} className="text-muted hover:text-ink hover:underline">
              {crumb.name}
            </Link>
            <span className="text-muted" aria-hidden="true">
              ›
            </span>
          </Fragment>
        ))}
        <span className="min-w-0 truncate font-bold" aria-current="page">
          {titleOf(map)}
        </span>
      </nav>
      <Link
        href={to(up.path)}
        className={`${button.tool} pointer-events-auto ml-auto shadow-sm`}
        data-testid="zoom-out"
      >
        <Icon name="zoomOut" />
        Zoom out
      </Link>
    </div>
  )
}

/**
 * `to` makes a view's path the address to link (the switch and the people's filters ride
 * along); `here` is this view's own path, which the filters' form sends itself to, with the
 * switch (`shading`); `filter`: the people's two filters; `shown`: how many of the people the
 * list shows; `showMore`: this view's address with so many.
 */
export function MapPanel({
  map,
  to,
  here,
  shading,
  filter,
  shown,
  showMore,
}: {
  map: MapData
  to: To
  here: string
  shading: boolean
  filter: PeopleFilter
  shown: number
  showMore: (people: number) => string
}) {
  const { panel } = map
  // Miles are from the viewer's own ZIP code in an area's lists and in their own point's.
  const fromYou = panel.kind === 'area' || panel.of === 'you'
  const people = (
    <People
      people={panel.people}
      fromYou={fromYou}
      filter={filter}
      filterForm={<Filters here={here} shading={shading} filter={filter} />}
      shown={shown}
      showMore={showMore}
    />
  )
  const own = panel.kind === 'point' && panel.of === 'you'
  return (
    <PanelFrame
      path={here}
      className="flex w-full flex-none flex-col gap-5 border-line bg-paper px-4 pt-5 pb-8 sm:px-6 lg:w-[392px] lg:border-l"
    >
      <header>
        <PanelTitle
          path={here}
          className="scroll-mt-24 rounded-control text-[28px] leading-[1.1] font-black tracking-[-0.03em]"
        >
          {panel.kind === 'point' && panel.group ? (
            // A local group's name opens its page.
            <Link
              href={groupPath(panel.group)}
              className="hover:underline"
              data-testid="group-page"
            >
              {panel.name}
            </Link>
          ) : (
            titleOf(map)
          )}
        </PanelTitle>
        {own && (
          <p className="mt-1 text-[15px] text-muted" data-testid="your-town">
            {panel.name}
          </p>
        )}
        {panel.kind === 'point' && <PointCard panel={panel} />}
        {panel.kind === 'area' ? (
          <Numbers counts={panel.counts} of="">
            <Stat
              value={panel.counts.groups}
              label={panel.counts.groups === 1 ? 'local group' : 'local groups'}
            />
          </Numbers>
        ) : (
          <Numbers counts={panel.near} of={` within ${NEARBY_MILES} miles`} />
        )}
      </header>

      {panel.kind === 'area' ? (
        <>
          {map.selection.kind === 'us' && <NearYou map={map} to={to} />}
          {panel.groups.length > 0 ? (
            <Part title={GROUPS} testId="map-groups-list">
              <Groups groups={panel.groups} fromYou={fromYou} to={to} />
            </Part>
          ) : (
            <Quiet testId="map-nothing">
              {panel.events.length > 0
                ? 'No local group or circle here yet.'
                : 'No local groups, circles or events here yet.'}
            </Quiet>
          )}
          {panel.events.length > 0 ? (
            <Part title="Events" testId="map-events-list">
              <Events events={panel.events} fromYou={fromYou} to={to} />
            </Part>
          ) : (
            panel.groups.length > 0 && <Quiet testId="map-nothing">No events here yet.</Quiet>
          )}
          {people}
          {panel.below && (
            <Areas title={panel.below.title} rows={panel.below.rows} to={to} testId="map-below" />
          )}
          {panel.towns && panel.towns.length > 0 && (
            <Areas title="Towns" rows={panel.towns} to={to} testId="map-towns-list" />
          )}
        </>
      ) : (
        <>
          {panel.groups.length > 0 ? (
            <Part title={GROUPS} testId="map-groups-list">
              <Groups groups={panel.groups} fromYou={fromYou} to={to} />
            </Part>
          ) : own ? (
            // The one place that offers it (Spec, The panel): the viewer's own view, where no
            // local group or circle lies within `NEARBY_MILES`; to whoever is in a local team
            // too (Simon, 2026-12-08; rule 42).
            <section
              className="flex flex-col items-start gap-3 panel bg-paper-2 p-4"
              data-testid="map-groups-list"
            >
              <p
                className="text-lg leading-tight font-extrabold tracking-[-0.01em] text-blue"
                data-testid="none-nearby"
              >
                No local group or circle within {NEARBY_MILES} miles.
              </p>
              <Link href="/teams/new" className={button.primary} data-testid="create-community">
                Start a local circle
              </Link>
            </section>
          ) : (
            <Quiet testId="map-groups-list">
              <span data-testid="none-nearby">
                No {panel.group && 'other '}local group or circle within {NEARBY_MILES} miles.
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
    </PanelFrame>
  )
}
