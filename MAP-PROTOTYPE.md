# The map page: the prototype

Branch `map-prototype`, worktree `pfp-hub-map`. Nothing here is merged or deployed; `README.md` and `CLAUDE.md` are not updated, so this file is the only description. It is built to the Spec of the shared vault's task `projects-tasks-notes/improve pfp hub/add a events and groups map.md` ("the Spec" below; its sections are cited by their titles), which Simon decided on 2026-11-29 after he saw the first version and amended after his second look: in every point, since the vault's item `bring the hub map to its Spec` of that day (11.12 and 11.13 say what it changed). The older merged spec (`other-files/hub map prototype 2026-11-29/hub map prototype, merged spec.md`, once `/tmp/pfp-map/merged-spec.md`) is superseded: nothing here follows it where the two differ.

Whoever implements the page for real reads the Spec, then section 11 here, which says what has to go, change or be added before a merge.

How it came about: two agents built the first version (the boundary data and its generator, the geometry, the counts, the events, two invented worlds; then the page as it is drawn and moves), a third reviewed it in part, and a fourth reworked it to the Spec on 2026-11-29: `origin/main` merged in, the map about members, the shading per million residents, "You", the ring around a point alone, the people's filters, `/people` leading here. A fifth reviewed that the same day, made the Spec's amendment on members without a ZIP code, and fixed what was clearly broken; its findings and the points for Simon are the vault's `other-files/hub map prototype 2026-11-29/hub map prototype, review.md`. A sixth (the vault's item `bring the hub map to its Spec`, 2026-11-29) merged `origin/main` in again, made the four points in which the Spec had moved on ("You" on one's own dot, the shading's fixed scale, "Show 50 more", miles in steps of 5 everywhere) and the eleven the review had left open.

## 1. Run it

The worktree has its own stack in `.env` (not in git): Postgres on 5496, the tests' on 5497, the hub on http://localhost:3496.

```sh
npm run local -- --world today     # production's aggregates of 2026-11-29, invented people: 45 members
npm run local -- --world future    # 5,000 signed up, 400 members, 40 local groups, 12 events
npm run local                      # the standard seed, untouched
```

1. Each world has a database of its own beside the seed's (`pfp_hub_today`, `pfp_hub_future`, made on first use), so nothing overwrites anything. The command fills it anew (`-- --keep` leaves it), prints whom to look as with a sign-in link each, and starts the hub. **Switching worlds** is stopping the one (Ctrl-C) and starting the other: 6 seconds to "Ready" for today's, about a minute for the future's since main writes a history of every row (#111, merged on 2026-11-29: 5,000 people are filled in), the first page a few more.
2. **Looking as someone**: any page opens signed in as the world's first viewer. Another one: their printed link in a private window (it works once; a fresh one: `DATABASE_URL=postgresql://postgres:postgres@localhost:5496/pfp_hub_<world> npm run sign-in-link -- <address>`), or start with `LOCAL_SIGN_IN_AS=<address> npm run local -- --world <world> --keep`.

| World | Address | What their map shows |
| --- | --- | --- |
| today | `new-york@world.example` | A trial member in Manhattan (10025), one of 6 members within 50 miles (15 signed up there). Their own dot is New York's, of 5 members. Their own view: "No local group within 50 miles." with "Create your local group"; the rally at Union Square 4 miles off. |
| today | `dc@world.example` | The member in DC, who leads "DC for a Pause", the one local group: it stands first in their own view, with "Lead". |
| today | `admin@world.example` | An admin without a ZIP code: no dot says "You", "Add your ZIP code" where "See what's near you" stands; `/map/you` leads to `/map`; last in the US's list of people, marked "You", and in no other list. |
| today | `elena.vasquez@world.example` | A trial member with a ZIP code in Puerto Rico (00907), which the map does not have: no dot says "You", and no row asks for a ZIP code. No sign-in link is printed for her: `npm run sign-in-link` makes one (2). |
| future | `nearby@world.example` | A trial member in Minneapolis, in no group: 7 members within 50 miles, their own dot Minneapolis's, of 5; "Minneapolis for a Pause", forming, 1 mile off, with Join, first in their own view. |
| future | `far@world.example` | A member in Elko, Nevada, the one member (and the one signup) within 50 miles: "Create your local group", the nearest event 509 miles off. |
| future | `admin@world.example` | An admin, in Chicago. |

3. The worlds' numbers (tested in `scripts/map-worlds.test.ts`). **today**: 333 people; 99 signed up as the map counts (a confirmed address or a place in the hub, and a ZIP code in a state), per state as production's table; 1 more confirmed with a ZIP code in Puerto Rico, which the map does not have; 230 unconfirmed, 64 of them in the Manhattan ZIP code 10027; 45 in the hub, the map's members: the 9 who were in it on the morning of 2026-11-29, and the 36 who had answered the onboarding of before v2, whom the core team let in that day (main's migration `nobody_onboarded`; the world had them at the door until this branch took main's merge, which has no such standing any more); 41 of them have a ZIP code in a state (IL 7, NY 6, CA 5, and 17 more states and DC), 3 have none, 1 has Puerto Rico's; 23 applied and wait; 1 established local group in DC, 2 national teams; the events of the fixture. So today's map says "45 members · 1 local group", below it "103 signed up" (the 99 and the 4 members without a ZIP code on the map), and has 25 dots, New York's (5), Chicago's (5) and Los Angeles's (4) the largest. Which states the 36 are in is production's table of who stood at the door; which of them had applied and which were let in is invented, spread evenly. **future**: 5,000 signed up, 70 to 80 in 100 of them within 25 miles of the middle of one of the 50 largest metropolitan areas; 400 of them members; 40 local groups in the town areas with most members (15 established, 25 forming), each in its town as a group created in the hub is (2.9); 12 upcoming events from the day of seeding on, 8 in person, whose "RSVP on Luma" links lead to pages Luma does not have.
4. Today's events are the fixture's, and real: the last one is on 2026-12-09. From 2026-12-10 the world "today" has no event unless the fixture is made anew (6).
5. **If the page reloads over and over** in `npm run local` (the console says "HMR hash mismatch"): stop it, `rm -rf .next/dev`, start it again. Turbopack's cache of an older state of the source does that, after the source changed while no server ran (a pull, a checkout, an edit, a build). The worktree was left without `.next`.

## 2. The page as it is now

Terms as the Spec has them: a **member** is in the hub, and is shown by their ZIP code in a state or DC; one without such a ZIP code is in the US's numbers and last in its list of people, and in no other area, list or dot; **signed up** is a member, or whoever else has such a ZIP code and a confirmed address; a **town area** (in the code a place) is a town with a fixed centre, of the ZIP code regions around it; **within 50 miles** of a point is by the distance from a ZIP code's centre to the point.

1. **Layout.** `HubFrame` has `full`: no column, the page lays out the window's whole width. From 1,024 px on the map fills what the 392 px panel leaves and stays in place (sticky, below the top bar) while the page scrolls the panel past it; the legend with the switch stands at the map's foot. Below 1,024 px one column: the map (in the frame's proportions, 390 by 244 on a phone), the legend, the panel. Nothing pans or pinches; a touch on the map scrolls the page.
2. **The map is a client component** (`components/map-view.tsx`). The server draws the same svg for the first load, so the page works without scripts (every shape, dot and mark is a link); after that the browser draws each next view itself from `getMap`'s numbers and the shapes it has (`lib/map-shapes.ts`: the states in the page's script, a state's districts as a chunk of their own, fetched once). The page below `/map` is mounted anew for every selection (Next keys it by the path), so what must outlive that is kept beside the component, in `camera`.
3. **The zoom** (`fly`, `flight`): from the view the map shows to the next, along van Wijk and Nuij's path, eased, 380 to 700 ms by its length; at once under `prefers-reduced-motion`, and no CSS animation runs then either. A click on the map begins it at once, towards about where the link's view will be (`zoomAhead`), and the page that then comes bends it to the exact view. While it goes: the districts of the state in view fade in, those of the state left fade out, the neighbours dim, the other insets go. Back and Forward zoom too.
4. **Marks keep their size on the screen.** Shapes are in the frame's units and zoom; every mark (a dot, a local group's square, a flag, a label) is drawn in pixels and scaled back by the view (`map-px` in `app/globals.css`). Dots are smaller on a small map and grow, up to three times, the further the view is zoomed in.
5. **Members, in two ways, by the switch** right of the legend (Dots, Shading; `shade=1` in the address). Both are the page's.
   1. **Dots**: one per town area with at least one member, in ink, its area by its members. Who only signed up is on no map. Town names with their members stand beside the largest dots of a zoomed view where they have room.
   2. **Shading**: each state, and each district the view draws, is filled by its members per million residents (`share`): ink in paper, without steps, by the logarithm of the share, on a scale that the code fixes (`SCALE`, `shadeOf`, `shadeFill` in `lib/map-shapes.ts`): from 0.02 per million (14 in 100 ink) to 10 (86 in 100), and whatever has more is as dark as 10. So an area has the same fill in every view, a state with a single member is already clearly shaded (the largest, California, at 17 in 100 ink), and twice the share is the same step darker anywhere. An area without a member stays plain land. The legend is the scale as a bar with the value at each end, "0.02" and "10+", and "members per million residents". No dots then, but the selected town area's own and the viewer's own (6); squares and flags stay. In the dark the fills run from dark to light: more members, more ink, which is light there. The two ends are for the hub's size of 2026-11-29 and are raised by hand as it grows (8.5).
   3. A state's residents are the Census Bureau's Vintage 2025 estimates of July 1, 2025 (`lib/population.ts`, which names the file); a district's are its state's divided by its districts (`residentsOf` in `lib/map.ts`).
6. **What else is drawn.** The states; the districts of the state in view, as hairlines with their numbers: a state's own view, a district's (the selected one a pale blue fill), and around a point the districts of the state the point lies in. In a state's or a district's view the neighbours are faded and stay links, and the state has an ink outline; around a point nothing is faded. A local group is a red square at its town's dot, hollow while it is forming; an in-person event a blue flag with its day ("Dec 5") whose tip ends at the venue. **"You" is the viewer's own dot** (Spec, The map, 3): the dot of the town area they are counted in is full ink in a ring, has a pill in ink on it that says "You", its tip ending at the dot's edge, and opens their own view, not the town area's; nothing stands at their ZIP code. With the shading, where no dots are drawn, it stands at its town's centre all the same, as a mark of one member's size, without the town's name beside it. A flag stands above its spot, below it where that would cover something, and a pill's height further out where both would; where an event's spot lies in a dot, it stands clear of the dot on a longer tip, and no flag and no name stands on the viewer's own dot.
7. **The ring** of 50 miles is drawn in a point's view alone, around the point, with a faint fill. It is what the panel lists there.
8. **Hover** (a mouse; the keyboard's focus shows the same; a touch has none; a screen reader hears each link's `aria-label`, which says the same, and not the box): a box beside the pointer with the name and the members: a state's or a district's ("Texas · 38 members", with the shading "38 members · 1.2 per million"), a dot's, the viewer's own with "You" before it ("You · Minneapolis, MN", "5 members"), a local group's own ("Forming local group · 3 members"), and an event's day, hour and venue. Nothing of signups.
9. **Where a local group stands**: at the centre of its town's area, which is the town area of its ZIP code. Since `origin/main` of 2026-11-29 a group created in the hub has the ZIP code nearest its town's Census point (`createCommunity`), so it stands in the town it names; an older one, or one in a town the Census does not know, has its creator's ZIP code, and stands in that one's town area. Never at the ZIP code itself.
10. **The panel** (`components/map-panel.tsx`): crumbs, the name, the members and the local groups as figures, and below them, smaller, how many signed up: the only place that says it.
    1. **The US**: one compact row, "See what's near you", which opens the viewer's own view (without a ZIP code, "Add your ZIP code"; with one that is on no map, a territory's, no row); then Local groups nearest the viewer first, each with Join; Events soonest first, the online ones too, and those in person whose venue is off the map (6); People; States by members.
    2. **A state or a district**: Local groups, Events, People, a state's Districts and its Towns by members.
    3. **A point**: its card (the viewer's own: "Near you" and the town; a town area: town and state; a local group: its name, which opens its page, Forming or Established, town, miles, members, the first line of its description, Join; an event: title, day and time, venue, "RSVP on Luma"); the members within 50 miles and, smaller, how many signed up there; the local groups within 50 miles first, nearest first, each with Join, and where there is none "No local group within 50 miles.", in the viewer's own view with "Create your local group", the only place that offers it (and only to whoever is in no local group: rule 42); the events within 50 miles, or the nearest one, marked; People; the Towns whose centre lies within 50 miles.
    4. A list shows its first rows (3 events or groups, 6 areas, 8 people) and folds the rest ("37 more"). The people are not folded: "Show 50 more" adds 50 at a time (`people=58` in the address; "Show 37 more" where fewer are left), and never more than 508 show, whatever the address asks for: then the line says "The first 508 of 4,754." (Spec, People, 4). Areas and towns have one number, under the head "Members"; areas without a member are names alone in the fold ("No members yet: …"). A list without rows is one quiet line.
    5. **While a click's page is on its way** the panel is dimmed (after a fifth of a second), since the map has zoomed already and the panel still says the selection before (`PanelFrame` in `components/map-arrival.tsx`).
11. **People** (Spec, People): the members who live in the area, or within 50 miles of the point (in the US's view every member, those without a ZIP code on the map last), the viewer among them, marked "You"; nearest first, from the viewer in an area's view and from the point in a point's, by the miles the row says, which are in steps of 5 from the viewer's own ZIP code as from any other point ("5 mi from you", "35 mi"; 5.1), and by name within a step. Two filters in the row of the title: Interests, a drop-down of ten boxes (whoever has every one picked), and hours a week, a select (at least so many). They are a form that sends itself on every change to the view's own address (`FilterForm`), so they apply at once and stay in the address (`interests`, `hours`), and every link of the page carries them, the map's too. The drop-down stays open while one picks; a click or the keyboard's focus beside it, or Escape, closes it, and Escape gives the focus back to its summary. Without scripts a button "Filter" sends them. "Nobody matches these filters." where they leave nobody.
12. **The keyboard.** "Skip the map" is the first stop of the page's own part, seen only while it has the focus, and leads to the panel's title: the whole US has up to some hundred links in the map (79 in today's world, 315 in the future's), and the panel's lists lead to the same views. A selection (Enter or a click on a state, a dot, a mark, a row) puts the focus on the panel's title, which names the new view, without scrolling: the link that was entered is gone with the page before (2.2), and the next Tab started at the top bar. "Show 50 more" puts it on the first row it adds. The switch and the filters keep it where it is. The viewer's own dot is one stop; its pill is the mouse's and the finger's (`PanelTitle`, `PeopleRows` in `components/map-arrival.tsx`).
13. **A phone.** Dots at 0.7 of their size; the whole US has no state letters, and where it has more than six marks its events' flags are drawn small, without their day, and the squares smaller; "You" keeps its word. What is too small to tap is in the panel: States, Districts, Towns, Events, Local groups.
14. **`/people`** leads to `/map`, with whatever filters its address had (a redirect in `next.config.ts`); a profile stays at `/people/<id>`, under the tab Map, and its crumb says "Map"; its "mi from you" are in steps of 5 too. Nothing links to the People page any more.

## 3. The paths below `/map`

`app/map/[[...at]]/page.tsx`. `selectionAt` and `mapPath` of `lib/map.ts` turn one into the other; all are pages of the hub for `lib/links.ts` (`isHubPage`), so signing in leads back to them.

| Path | Selection | View |
| --- | --- | --- |
| `/map` | `{ kind: 'us' }` | The frame, `0 0 975 610`. |
| `/map/ny` | `{ kind: 'state', state: 'NY' }` | The state's bounds, with a margin. |
| `/map/ny-12`, `/map/ak-al` | `{ kind: 'district', district: 'NY-12' }` | The district's bounds. A state's one district is `<state>-al`, "Alaska at large". |
| `/map/you` | `{ kind: 'you' }` | The ring around the viewer's own ZIP code. |
| `/map/places/asheville-nc` | `{ kind: 'place', id }` | The ring around the town area's centre. |
| `/map/groups/<slug>` | `{ kind: 'group', slug }` | The ring around the group's town area's centre. |
| `/map/events/<id>` | `{ kind: 'event', id }` | The ring around the venue. `id` is Luma's before the `@`: `evt-7bHePD5a0jGCxex`. |

Lower case only: a state, a district or `you` in capitals (`/map/NY`, `/map/NY-12`) leads to its address in lower case, with its query; anything else is not found, and so is a group the viewer may not see, a hidden one, one without a ZIP code, and an event that is online, off the map or over. `/map/you` without a ZIP code on the map leads to `/map`, with its query. In the query: `shade=1` (the shading), `interests=<key>` once per interest and `hours=<key>` (the people's filters; `hours=any` is what the form sends for no filter), all carried by every link of the page; and `people=<n>` (how many of the list's people show: 8 without it, 508 at most; `shownOf` in `lib/people-filter.ts`), which no link carries on.

## 4. What is where

| File | What |
| --- | --- |
| `lib/projection.ts` | Albers USA: d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written out. `project(lat, lon)`, `insetOf`, `insetOfState`, `ringAround`. Pure: the browser has it. |
| `lib/map-shapes.ts` | Pure, the browser has it: `STATES`, `districtsOf(state, wide?)`, `US_VIEW`, `viewOf`, `zoomOf`, `inView`, `dotRadius`, and the shading: `SCALE` (its two ends, fixed), `shadeOf`, `shadeFill`, `shareLabel`. |
| `lib/map.ts` | Server only (it loads the ZIP table); hands on all of `lib/map-shapes.ts`. `DISTRICTS`, `PLACES`, `placeById`, `placeOfZip`, `districtOfZip`, `residentsOf`, `spotOfZip`, `spotAt`, `zipOfVenue` (the ZIP code area an event's venue lies in: the one its address names, else the nearest, `zipAt`; `nearestZip` of `lib/zip.ts` is main's, of one state), `placesWithin`, `selectionAt`, `mapPath`, `ringOf`, `timeZoneOf`. |
| `lib/population.ts` | Each state's residents, with its source. |
| `lib/people-filter.ts` | The people's two filters: `filterOf` (from the address), `passes`, `filters`, `filterQuery`, `AT_LEAST`; and how many of them show: `SHOWN`, `shownOf`. |
| `lib/luma.ts`, `lib/luma-fixture.ics` | The calendar's feed: `parseCalendar`, `upcoming`, `listEvents`. |
| `data/map.ts` | `getMap(person, selection, now?)`: everything the page shows (5). Rule 54 is stated in `data/rules.ts`. `data/profiles.ts`: `listPeople(viewer, own)`, with the viewer for the map. |
| `scripts/generate-map.ts`, `lib/map/` | `npm run generate-map` and its output (7). |
| `scripts/map-worlds.ts`, `scripts/local.ts` | The two worlds, and `--world`. |
| `app/map/[[...at]]/page.tsx` | The page: `sceneOf` picks what the map draws out of `getMap`'s answer (no list of the panel and no number of signups reaches the browser as data), the query, and the layout. |
| `components/map-view.tsx` | The map, a client component: `Frame` (the hover's box and outline), `Scene` (the svg, the flags' and labels' layout), `camera`, `fly`, `flight`, `zoomAhead`. |
| `components/map-panel.tsx`, `components/map-key.tsx` | The panel with the people's filters; the legend with the switch. Server components. |
| `components/map-arrival.tsx` | What the panel does when a selection or "Show 50 more" changes it, a client component: `PanelFrame` (dimmed while a click's page is on its way), `PanelTitle` (takes the focus that a selection lost; "Skip the map" leads to it), `PeopleRows` (the focus on the first row that was added). |
| `components/filter-form.tsx` | `FilterForm` (People's, reused) and `FilterMenu`, the drop-down: client components. |
| `app/globals.css` | The map's styles, at its end: the colors by role, `map-px`, what fades. |
| `components/hub-frame.tsx` | The tab Map stands where People stood; a page with `tab="people"` (a profile) stands under it; `full`. |
| `next.config.ts` | `/people` to `/map`. `app/people/page.tsx` is untouched and unreachable; `app/people/[id]/page.tsx`: the crumb. |
| `lib/zip.ts` | `pointOfZip`, `milesApart`, and `personMiles`: a person's miles from a point as every page says them, in steps of 5 (the map's lists, a profile, the People page while it is there). `lib/format.ts`: `eventStartLabels`. `lib/env.ts`: `LUMA_CALENDAR_ICS`. |

Every part has a `data-testid`. Tests: `lib/projection.test.ts`, `lib/map.test.ts` (the shading's scale, the residents, a venue's ZIP code area and the three ZIP codes of 8.2 too), `lib/luma.test.ts`, `lib/people-filter.test.ts` (the filters, and how many people show), `lib/zip.test.ts` (`personMiles`), `data/map.test.ts` (rule 54 and what else the function returns; an event off the map and one beside a state line, on a calendar of its own behind `LUMA_CALENDAR_ICS`), `scripts/map-worlds.test.ts`, and `getMap`'s line in the table of `data/hub.test.ts` (rule 22). The page, the map's component, the panel and `components/map-arrival.tsx` have none: they were checked by looking, by clicking and with the keyboard (12). `npm run check` is green: 63 files, 1,178 tests.

## 5. `getMap`'s return type

`getMap(person, selection, now = new Date()): Promise<MapData | null>`. Null for whoever is not in the hub, and for a selection that there is not. The shapes are not in it: the page takes them from `lib/map.ts` (`STATES[code].d`, `districtsOf(state)`), which are nobody's secret.

```ts
type Counts = { members: number; signedUp: number }   // signed up: the members among them; the US's: also the members without a ZIP code on the map
type AreaCounts = Counts & { groups: number }
// A state or a district; `share`: its members per million residents.
type AreaRow = AreaCounts & { code: string; name: string; path: string; share: number }
// A town area with at least one member. No number of signups: rule 54 has none per town.
type Dot = { id: string; name: string; state: string; x: number; y: number; path: string; members: number }

// TeamCard of data/teams.ts (kind: 'local_community' is Forming, 'local_group' Established; place,
// size, lead, role, way: what JoinTeam of components/team-card.tsx takes), on the map.
type MapGroup = TeamCard & { line: string; state: string; x: number; y: number; path: string }

type MapEvent = {
  id: string; title: string
  day: string; time: string      // "Sat, Dec 5", "12:00 PM EST": by the clock at its venue; online, Eastern
  url: string                    // "RSVP on Luma"
  online: boolean                // without coordinates
  venue: string | null; state: string | null; x: number | null; y: number | null
  miles: number | null
  path: string | null            // none online, and none in person off the map (abroad, a territory): venue alone
}

// A member. `interests`, `hours`: what the page's filters ask. `you`: the viewer. `miles`: in steps of 5.
type MapPerson = { id; name; standing; isAdmin; leads; interests; hours; town: string | null; miles: number | null; you: boolean }

type AreaPanel = {
  kind: 'area'; name: string; counts: AreaCounts
  groups: MapGroup[]             // nearest the viewer first
  events: MapEvent[]             // soonest first; for the US the online ones too, and those off the map
  people: MapPerson[]            // the members who live in it, nearest the viewer first (the US's: those without a ZIP code on the map last); all of them, unfiltered
  below: { title: 'States' | 'Districts'; rows: AreaRow[] } | null   // by members; none of a district
  towns: Dot[] | null            // a state's town areas with a member, by members; null for the US and a district
}

type PointPanel = {
  kind: 'point'; of: 'you' | 'place' | 'group' | 'event'
  name: string                   // the town (the viewer's own too), a group's name, an event's title
  group: MapGroup | null; event: MapEvent | null    // the card's, with miles from the viewer
  spot: Spot; ring: Ring         // Ring: { d, box, x, y }
  near: Counts                   // within 50 miles: by each ZIP code's centre
  groups: MapGroup[]             // the others within 50 miles, nearest first
  events: MapEvent[]             // the others within 50 miles, soonest first
  nearestEvent: MapEvent | null  // only where `events` is empty
  people: MapPerson[]            // the members within 50 miles, nearest the point first: near.members of them
  towns: Dot[]                   // the town areas with a member whose centre lies within 50 miles, by members
}

type MapData = {
  selection: Selection
  view: ViewBox                              // { x, y, width, height }, in the frame's proportions
  crumbs: { name: string; path: string }[]   // the US, and for all but a state the state; none for the US
  us: AreaCounts
  states: AreaRow[]                          // all 51, by name
  state: string | null                       // whose districts are drawn: a state's view, a district's, a point's state
  districts: AreaRow[] | null                // that state's, in their order
  dots: Dot[]                                // every town area with a member
  largest: number                            // for dotRadius(members, largest)
  groups: MapGroup[]                         // every local group, as a mark
  events: MapEvent[]                         // every upcoming event in person, as a mark
  you: { town; place; path } | null          // the viewer's own: `place`, the town area whose dot says "You"; `path`, their own view
  needsZip: boolean                          // the page asks for a ZIP code: they have none, or one of no region
  canCreate: boolean                         // "Create your local group" is theirs (rule 42)
  panel: AreaPanel | PointPanel
}
```

1. **Miles**: in an area's lists and on a point's card they are from the viewer's own ZIP code (the page says "35 mi from you"); in a point's lists from the point ("35 mi"). A person's miles are in steps of 5 and never under 5, from the viewer's own ZIP code as from any other point (Spec, Access and privacy, 4), by one function, `personMiles` of `lib/zip.ts`, which a profile uses too; the list is sorted by these miles, then by name, so its order tells no more. The viewer's own miles from their own ZIP code are 0, and their row says none. Who is within 50 miles is decided by the exact distance. A group's and an event's miles are exact: their spots are public.
2. **`you`** is null without a ZIP code on the map. It holds no spot and never a district: `place` is the town area the viewer is counted in, whose dot of `dots` the map draws as theirs.
3. **`people`** is the whole, unfiltered list; the page filters it (`passes`) and shows the first 8, or as many as `people` in the address says, at most 508 (`shownOf`). None of the list reaches the browser but the rows shown.
4. **The scale** of the shading is not in it: it is fixed in `lib/map-shapes.ts` (`SCALE`).
5. Sizes on the screen: the shapes, the ring and every position are in the frame's units; a mark is drawn in pixels (2.4).

## 6. Events

`LUMA_CALENDAR_ICS` is the feed's address (PFP's: `https://api.lu.ma/ics/get?entity=calendar&id=cal-XeW2m73s6p0QXko`); read at most every 15 minutes, kept on a failure, one line in the log. An event with `STATUS:CANCELLED` is left out (`parseCalendar`). Whether Luma keeps a cancelled event in its feed, and marks it so, is not known: on 2026-11-29 the feed had 16 events, every one `STATUS:TENTATIVE`, none cancelled. An event with coordinates is in person, and lies in the ZIP code area its address names where that is on the map within 25 miles of the coordinates, else in the nearest (`zipOfVenue`): that says its state (so its lists and its time zone), its district and its town. One whose venue is off the map (abroad, a territory: over 100 miles from every ZIP code area of a state) is in person all the same, and listed like an online one: for the whole US alone, by Eastern time, with its whole venue, on no map and without a view. Without it, the fixture: the feed of 2026-11-29 with the `ORGANIZER` lines and "Hosted by …" taken out (the feed names its hosts; the repository must not). To make it anew: fetch the feed into an empty folder outside the repository, drop every `ORGANIZER` line and cut "Hosted by …" from the end of each `DESCRIPTION` (`/tmp/pfp-map/b1-scratch/make-fixture.py <cal.ics> lib/luma-fixture.ics` does both, while it is there); `lib/luma.test.ts` holds the fixture against both and names its events, so the tests change with it. Prototype-only: `LUMA_FIXTURE` names another fixture file (the future's, written to `tmp/` when its world is seeded).

## 7. The generated files, and what the pages weigh

`npm run generate-map` (7 seconds with the downloads kept, `-- --dir <folder>`; 45 MB of them otherwise): Census cartographic states 2025 (1:20,000,000 for the outlines, 1:500,000 to clip to the shoreline), TIGER/Line 2026 districts of the 120th Congress, and the 2010 ZIP code populations that `generate-zip-towns` uses. mapshaper 0.6.121 runs through `npx`: no dependency was added. It writes `lib/map/`, 4.5 MB in git, the same on every run. The states' residents are not its work: `lib/population.ts` is copied by hand (11.9).

| File | Raw | Gzipped | Who gets it |
| --- | --- | --- | --- |
| `states.json`: 51 outlines to 0.1 unit, bounds, a label's spot, `wide` | 33.0 KB | 12.4 KB | The browser, with the page's script. |
| `districts/<state>.json`: the districts to 0.01 unit (150 m; Alaska 450 m), and the state's outline of the same lines | 2,730 KB in 51 files; TX 252, CA 217, AK 132, FL 104 | 680 KB; TX 70, CA 59, AK 35, FL 28 | The browser, once per state: for a district's view, a small state's, a point's own state, and the states around a point. |
| `districts-wide/<state>.json`: the same simplified to 400 m (Alaska 1,200 m), for the 42 states whose own view is zoomed in less than 8 times | 1,083 KB in 42 files; TX 103, CA 97, FL 45, AK 44 | 300 KB; TX 33, CA 30, FL 12, AK 15 | The browser, once per state: for the whole state's view. |
| `places.json`: 861 town areas | 101.4 KB | 25.6 KB | The server. |
| `zips.json`: 33,641 ZIP code areas' districts, 891 regions' town areas | 404.7 KB | 86.0 KB | The server. |

The pages' HTML as the dev server sends it (2026-11-29, as the page is now; today's world has 45 members and 25 dots, where it had 9 and 6):

| Page | today | future |
| --- | --- | --- |
| `/map` | 185 KB, 38 KB gzipped | 435 KB, 66 KB |
| `/map/ny` | 193 KB, 42 KB | 331 KB, 61 KB |
| `/map/tx` | 270 KB, 72 KB | 442 KB, 93 KB |
| `/map/ny-12` | 195 KB, 50 KB | 311 KB, 67 KB |
| `/map/you` | 224 KB, 56 KB | 336 KB, 70 KB |

1. A view carries every dot and mark of the country, and around a point or in a state the districts of that state.
2. **A click** fetches the page's answer and, once per state, its shapes (Texas's wide districts: 33 KB gzipped).
3. **The people's rows** are the heaviest part, about 3.3 KB of HTML each: the first 8 always, 50 more with each "Show 50 more", 508 at most (2.2 MB, 2.5 seconds on the dev server at 4,754 members, where "Show all N" was 15 MB and 21 seconds).
4. **What remains.** A first load sends a state's districts twice, once in the HTML and once in the script's chunk. Every view carries every dot and mark of the country, so that the zoom has them on its way; the cure is to send only what is near the view and let the browser keep the rest. A district's file holds every border twice (once per neighbour); a topology would halve it.

## 8. Decisions where the Spec is silent

The Spec's own decisions are not repeated here. These are the page's, each the simplest reading.

1. **The projection is in the repository** (`lib/projection.ts`), not mapshaper's: the generator and the server project with the same function, so an event's coordinates and the ring are exact. A ZIP code's position is `spotOfZip` (its internal point from `lib/zip-centroids.json`, projected).
2. **A town area's name** is the town that holds most of its region's people. Its centre is the middle, by people, of that town's ZIP code areas within 40 miles of the largest. Regions of the same town and state within 40 miles are one town area (New York is 10 regions). The 2 regions of one ZIP code area alone are counted with the nearest town area of their state, so that no count is one ZIP code's. Three ZIP code areas lie in another state than their region's town (73960, Texhoma, Texas, in Guymon, Oklahoma's; 83414, Alta, Wyoming, in Idaho Falls's; 06390, Fishers Island, New York, in Norwich, Connecticut's): each has the nearest town area of its own state (Amarillo, 90 miles off; Jackson; Riverhead), so that a state's towns hold its own members alone (`placeOfZip`; no generated file changed).
3. **On the map** is a ZIP code of the 50 states and DC. A member with a ZIP code of a territory, or of no region the Census knows, is one without a ZIP code (Spec, Terms, 1): in the US's numbers and last in its list, with the town People said ("San Juan, PR"), and without miles; whoever else has one counts nowhere. So the US's numbers are the states' and those members'. As a viewer, such a member has no dot of their own and no view of their own; the row that asks for a ZIP code stands for whoever has none, or one of no region, and not for whoever has a territory's (`needsZip`): they have told us.
4. **A district for a ZIP code without an area of its own** is the one at its region's middle. A ZIP code area across a state line whose internal point lies in the next state is counted in its region's district, of its own state.
5. **The shading's scale runs from 0.02 to 10 members per million residents** (`SCALE` in `lib/map-shapes.ts`; the Spec says only how its ends are to be chosen). 0.02 lies just under the smallest share there can be, one member in California (0.025), so every area with a member is on the scale, and a single member shows clearly even there. 10 is a district of 8 members: in today's world (45 members) the fullest areas are DC and four districts with 2 members each (2.6 to 2.9 per million), so nothing is at the top yet, and the map uses most of the scale: its states run from 27 in 100 ink (Texas, 2 members) to 72 (DC). Whatever has more than 10 is as dark as 10, and the legend says "10+". At 400 members (the future's world) the states with members run from 42 to 74 in 100 ink, told apart but all in the upper half, and its fullest district has 6.3 per million; the two numbers are to be raised by then. States and districts share the one scale, so a district with one member (1.3 per million) is much darker than its state. In a state's view the neighbours are faded all the same.
6. **Around a point the districts of its state are drawn with the dots too**, not only with the shading: one map, whatever the switch. A click on that state's land then opens a district, as in the state's own view; a neighbour's opens the neighbour.
7. **How the viewer's own dot is drawn differently**: full ink (the others are 78 in 100), in a ring as the selected town area's has, with a pill in ink on it that says "You", as an event's flag is, its tip at the dot's edge. The pill and the dot are two links to the same view; the dot's is the keyboard's and the screen reader's ("You: Minneapolis, MN: 5 members"), the pill's the mouse's and the finger's alone. With the shading it is drawn at one member's size, not at its town's: the shading is what says how many there are, and a lone large dot would say it twice. It opens the viewer's own view, around their ZIP code, so the ring of that view is not centred on the dot; the town area's own view is reached from the panel's Towns. The legend does not explain it: it says what it is. A viewer always has such a dot: they are a member, so their town area has one.
8. **What a hover says of what has no members of its own**: an event says its day, hour and venue; a local group its own members. The viewer's own dot says "You" and then what any dot says, its town and that town area's members; the members within 50 miles of the viewer, which the flag "You" used to say, are the first number of their own view.
9. **The towns of a point's list** are the town areas whose centre lies within 50 miles, each with all its members: the dots in the ring. Their numbers need not sum to the ring's, which counts by ZIP code (5 in 100 people live over 50 miles from their own town area's centre).
10. **Towns are a state's and a ring's, not a district's**: a town area is no part of a district, and its number would exceed the district's.
11. **The lists of areas and towns show members alone.** How many signed up stands in the head of the panel and nowhere else, as the Spec says ("a number in the panel and nothing else"); so the US's list no longer says where signups cluster.
12. **The viewer's own row** has no miles in their own and an area's view, and stands first there (0 miles); in another point's view it has the point's, in steps of 5 like everybody's.
13. **A point's crumbs** are the US and its state, the viewer's own too.
14. **A local group's name opens its page** in its own view; the first version's link "Group page" is gone, since the Spec's card has none.
15. **Folds, quiet lines**: events and local groups show 3, areas 6, then "N more" (a `<details>`). "No local groups or events here yet.", "No local group here yet.", "No events here yet.", "No members here yet.", "No other local group within 50 miles.", "No events yet." The Spec's own lines are as it has them.
16. **The colors.** A dot is ink, the shading ink (a map shaded blue reads as an election map), "You" ink; a local group red, an event blue. "See what's near you" is blue with a red arrow; the callout of the viewer's own view pairs a blue title with its red button. Join in a list is the small ink button; red only as a view's main action (a group's own Join, "RSVP on Luma" in an event's own view, "Create your local group").
17. **In lists a venue is its first words** ("Union Square Park"); the event's own view has the whole address.
18. **Only the inset in view** is drawn in a zoomed view (Alaska and Hawaii lie below the Southwest in the frame). A large state's neighbours are the coarse outlines, which do not meet the state's own fine outline exactly: slivers of a few pixels along the border.
19. **The zoom begins before the page answers.** If the page then fails, the map stays where it flew while the panel shows the old selection, until the next click.
20. **Hawaii** is hit anywhere in its bounds in the whole US's view.
21. **How many people show is not carried on** (`people=58`): a change of the filters or of the view shows the first 8 again. "Show 50 more" says how many it adds where fewer than 50 are left ("Show 37 more"). At most 508 show at once (8 and ten times 50), whatever the address asks for, so that "never every member of the US at once" (Spec, People, 4) holds for a typed address too; where more are left then, the line "The first 508 of 4,754." stands in the link's place, and the filters or a smaller area lead to the rest. `people=all`, which the prototype had, is the first 8.
22. **A state's districts that the browser cannot fetch** (a lost connection) leave the state drawn without them until the page is loaded again; the panel still lists them (`districtsOf`).
23. **A person's miles are never under 5**: "5 mi from you" is anybody up to 7.5 miles away, the same ZIP code too, so the nearest step does not tell who shares one's ZIP code. A list is ordered by the miles it says and by name within a step, the viewer first in a list measured from themselves.
24. **An event in person whose venue is off the map** (abroad, a territory) is listed for the whole US, as the online ones are, filled as an event in person is, with its whole venue ("Parliament Square, London SW1P 3JX, UK") and no miles; it has no flag and no view. The Spec has an event with coordinates "in person and on the map", which one abroad cannot be; leaving it out would hide an event that is on our calendar.
25. **An event's state, district and town are its address's ZIP code's**, where the address names one of the map within 25 miles of the coordinates (a typo or another town's ZIP code counts for nothing); else the nearest ZIP code area's, as before, which beside a state line can be the next state's.
26. **The keyboard** (2.12): a skip link, not one tab stop with arrow keys inside the map, since the panel's lists already lead to every view and a skip link works without scripts. After a selection the focus goes to the panel's title only where it was lost (nothing has it), never on the first page of a visit, and without scrolling, so a click or a tap changes nothing one sees. The title shows the focus's frame after the keyboard, not after a click (the browser's `:focus-visible`).
27. **The panel is dimmed, not replaced**, while a click's page is on its way, and only for another view of the map (another path): the switch, the filters and "Show 50 more" keep the view. If the page never comes, it stays dimmed until the next click.
28. **A state, a district or "you" in capitals** leads to the address in lower case (2 parts, as `/map/Places/…`, are not found): each view keeps one address.


## 9. Prototype-only

Each is marked `PROTOTYPE:` in the code (`grep -rn PROTOTYPE app components lib scripts next.config.ts`): the two worlds (`scripts/map-worlds.ts`, its test, `--world` in `scripts/local.ts`); `LUMA_FIXTURE` in `lib/luma.ts`; and that `/people` is redirected in `next.config.ts`, temporarily, with the People page's code still behind it. This file is prototype-only too. The switch between dots and shading is not: both are the page's.

## 10. Known to be wrong, or unfinished

1. **A shaded district can tell a member where they were counted.** In their own view, a viewer who is the only member around sees one district filled: theirs, as the page counted it, right or wrong (3). So does a state's Districts list where they are its only member (today's New York viewer: "NY-13 · 1"). The page still never says it in words.
2. **Small numbers make large shares.** One member in a district is 1.3 per million, so a district with a single member is dark (62 in 100 ink) beside its state; today's darkest state is DC (2.9), a speck on the whole US. The scale is fixed (8.5) and has to be raised by hand as the hub grows: at 400 members the whole US is greys of the upper half.
3. **A district's count is wrong for some people** (6 to 9 in 100, by the Spec's own figure): a ZIP code belongs to the district that holds its centre.
4. **A local group's miles** are from its town area's centre, where it is drawn; Teams measures from the group's ZIP code. The two can differ near 50 miles, less since main places a new group at the ZIP code nearest its town.
5. **Town names** come from `lib/zip-towns.json` and are a census place's: in New Jersey and Pennsylvania some are a neighbourhood's ("Vista Center, NJ" for Jackson).
6. **Dots cover dots** in the whole US of the future's world; a state's or a point's view, and the panel's Towns, part them. A flag's long tip crosses the dot it stands clear of, and the ring of the viewer's own dot where its venue lies beside that dot (today's rally at Union Square). The viewer's own dot is drawn over its neighbours, so in a crowded town it can cover a smaller dot beside it.
7. **State lines run through water**: the states' shapes include rivers and bays, so Manhattan's districts show no water between them and New Jersey. A city's district at its own view is angular: its lines are simplified to 150 m.
8. **Before the browser has run the script** (a slow phone, no JavaScript) the marks' sizes are the stylesheet's guess from the window's width, and names and flags are laid out for a desktop: on a phone some then overlap until the script measures.
9. **A phone's whole US** is crowded in the future's world (216 dots, 40 squares, 8 flags on 390 by 244 pixels), and in today's its six dots are 5 pixels wide.
10. **A tall state is small**: every view has the frame's proportions (975 by 610), whatever the window's.
11. **Labels are measured by a rule of thumb** (6.5 pixels a letter), not by the browser.
12. **The hover's box can cover marks** beside the pointer, and the open drop-down covers the people it filters.
13. **The two filters do not look alike**: Interests is drawn by the page, the hours are the browser's own select.
14. **While a click's page is on its way** the panel is dimmed (2.10.5); it still shows the old selection's lists, which can be clicked.
15. **The build warns** of dynamic file access in `lib/luma.ts`: `LUMA_FIXTURE`, which goes (11.2).
16. **The dev server can reload in a loop** after the source changed while it was down (1.5).
17. **Weight**: 7.3 and 7.4. At 4,754 members (the future world's signups made members) `/map` is 636 KB of HTML (677 dots), and the list of people at its most, 508 rows, 2.2 MB.
18. **The keyboard**: the map's links still come before the panel in the page's order, behind "Skip the map" (2.12). After "Show 50 more" the focus is on the first new row, and the link itself is 50 rows further down.
19. **A cancelled event** is left out by its `STATUS` alone; whether Luma's feed marks one so, or drops it, was not seen (6).
20. **`components/map-arrival.tsx` listens to every click of the page** to know that a view is being left; a navigation that is not a click on a link (Back, the filters' form) does not dim the panel.

## 11. For whoever implements it for real

What has to go, change or be added before this can be merged. `npm run check` is green on the branch; `scripts/walkthrough.py` and `npm run smoke` were not run and the first will fail (4).

1. **Start from `origin/main`.** The branch has main of 2026-11-29 merged in up to `d8ae66e` (#113), twice that day (17 commits; one conflict, in the imports of `data/hub.test.ts`); main moves daily, so merge it again right before the pull request. What a merge can break is in the map's own files: #112 renamed what somebody is in a team (`role` to `access`, `RoleBadge` to `AccessBadge`) and took rule 53 for a team's roles, so the map's access rule is **rule 54** (`data/rules.ts`, `data/map.ts`, `data/map.test.ts`, `data/hub.test.ts`, the page, this file); if main has taken 54 by then, it takes the next free number wherever it is cited. #105 took the standing `onboarded` away. #113 notes every page somebody opens while signed in (`page_views`: the path without its query), so also which views of the map: `/map/you`, a state, a district, a town area, a group, an event; nothing of the map's own code does that, and the Spec's Access and privacy says nothing of it. On People and profiles main changed nothing else since the branch left it (`app/people/page.tsx` is as it was; `getProfile` and `ProfileView` only say `access` for `role`): the map's list of people lacks nothing of main's. The page's own files (section 4) carry over as they are; what follows is around them.
2. **The worlds go**: `scripts/map-worlds.ts`, `scripts/map-worlds.test.ts`, `--world` and `startWorld` in `scripts/local.ts`, `LUMA_FIXTURE` in `lib/luma.ts` (and with it the build's warning), this file. Until then they are how the page is looked at; the standard seed has to take their place (4).
3. **The fixture and the live feed.** `LUMA_CALENDAR_ICS` has to be set in Railway's variables and gets a line in README (`.env.example` has one). Without it the hub reads `lib/luma-fixture.ics`, in production too: decide whether production without the variable shows no events instead (simplest: the fixture only outside production). The fixture is the feed of 2026-11-29; its last event is on 2026-12-09, after which a local run shows none. The tests pin their own `now`, so they hold.
4. **The standard seed and the walkthrough** (CLAUDE.md, rule 5). `scripts/world.ts` needs the map's people: members with ZIP codes in several towns and states, a viewer with a local group within 50 miles and one without, one without a ZIP code, somebody who only signed up, a forming and an established group; `CAST` in `scripts/seeding.ts` and `scripts/seeding.test.ts` hold them. `scripts/walkthrough.py` gets the map's pages (`PAGES`, `checks`): the US, a state, a district, each kind of point, the shading, the filters, at both widths, light and dark, with `scripts/color_balance.py` on them; and loses People's: it opens `/people` in a dozen places (its `PAGES`, the filters' checks around line 1400, a link named "People" at 2271), all of which now land on `/map`.
5. **The People page goes.** Delete `app/people/page.tsx`; make the redirect permanent (or a page that redirects, as `app/p/[id]/page.tsx` does); `listPeople` then has one caller, the map, and loses its `own`; `lib/people-filter.ts` is the filters' one home (the People page has its own copy, which goes with it); `FilterForm` stays, the map uses it; `TagPicker` and `Choice` stay (the application uses them). A profile's `tab="people"` becomes `tab="map"` and the `Tab` type loses `'people'`. Texts that send people to People: the seed's and production's quest of a local community tells its members to look there; the redirect carries them, the words should say Map. Until it goes, the People page says its miles in steps of 5 too (`personMiles`), so nothing of the hub says a person's miles to the mile.
6. **README and `CLAUDE.md`**: the routes below `/map` and the query; rule 54 as `data/rules.ts` now states it, and rule 6's "People"; the map's files in Layout (`components/`: two more client components, `map-view.tsx` and `FilterMenu`; `lib/`: `map.ts`, `map-shapes.ts`, `projection.ts`, `population.ts`, `people-filter.ts`, `luma.ts`); `npm run generate-map`; README's "People and Resources" rewritten for the map; the look check; the UI lines the page adds (rule 5's list of texts): "See what's near you", "Add your ZIP code", "No local group within 50 miles.", "members per million residents", the quiet lines of 8.15.
7. **Tests to add**: the panel's order and lines, the map's component, `components/map-arrival.tsx` (the page's query has its tests since 2026-11-29: `lib/people-filter.test.ts`). Each access rule has its test (rule 54: `data/map.test.ts`). `data/map.test.ts` gives the hub a calendar of its own through `LUMA_CALENDAR_ICS` and a stubbed `fetch`, not through `LUMA_FIXTURE`, so those tests stay when `LUMA_FIXTURE` goes.
8. **Decide with Simon** what section 10 leaves open, first of all 10.1 (a shaded district in one's own view); 8.11 (whether the core team needs signups per state in a list); and what 8.5, 8.7, 8.21 and 8.24 chose where the Spec is silent (the scale's two numbers, how "You" looks, the most people at once, an event abroad).
9. **The residents** (`lib/population.ts`) are the Census's estimates of July 2025, copied by hand from its file; a new vintage comes each December. If that is to be the generator's work, `scripts/generate-map.ts` can fetch the file as it fetches the others.
10. **Cost.** `getMap` reads every person of the hub and every count on each request, and the browser gets every dot of the country. Fine at 400 members; at some thousands, count once a minute and send what is near the view (7.4).
11. **No schema change**: the page needs no migration.
12. **The review's open findings** (the vault's `hub map prototype, review.md`, "Not fixed", 1 to 11) are all done since 2026-11-29: 1 "Show 50 more" (2.10.4); 2 "Skip the map" and 3 the focus on the panel's title (2.12); 4 an event abroad is listed in person, not as online (8.24); 5 a cancelled event is left out, which Luma's feed could not show (10.19); 6 an event lies in its address's ZIP code area (8.25); 7 the three ZIP codes have a town area of their own state (8.2); 8 a viewer with a territory's ZIP code is not asked for one (8.3); 9 capitals lead to lower case, and the query goes along (8.28); 10 the panel is dimmed while a click's page is on its way (8.27); 11 the panel's two boxes are `panel`s. Of its design points, 1 (miles from oneself in steps of 5 too) and 3 ("Show 50 more") are the Spec's now; 2 (a lone member sees the district they were counted in) and 4 ("members" means two things on a group's card) stand as they were.
13. **The Spec's four points of Simon's second look** are in since 2026-11-29: "You" is the viewer's own dot (2.6, 8.7); the shading's scale is fixed, from 0.02 to 10 (2.5.2, 8.5); "Show 50 more", never everyone at once (2.10.4, 8.21); a person's miles in steps of 5 from the viewer's own ZIP code too, on the map and on the profile, by one function (5.1, 8.23).
14. **What the walkthrough and the look check will meet**: a profile says "5 mi from you" for whoever lives within 7.5 miles (the walkthrough asks a profile for "mi from you" alone, which holds; a team's miles are exact as before); the map has a link that shows only with the focus ("Skip the map", `data-testid="skip-map"`), the title `#map-title` that takes the focus, and no colour that the prototype had not: "You" and the skip link are ink.

## 12. Proof

1. **Screenshots for Simon**, of the page as it is (taken anew on 2026-11-29 after the page was brought to the Spec, under the names they had): the vault's `other-files/hub map prototype 2026-11-29/`, twelve files whose names begin with "hub map prototype, ": 01 the US today, the mouse on "You"; 02 the US in the future's world; 03 the US shaded, the mouse on Texas; 04 and 05 Texas with its districts, in dots and shaded; 06 a district; 07 and 08 the viewer's own view with a local group nearby and without one; 09 a local group's view and 10 an event's, shading on; 11 the people's filters in use, in dark mode; 12 a phone: the US, the viewer's own view, a local group's view shaded in the dark.
2. **Looked at**: both worlds as each of their three viewers, at 1440 by 900 and 390 by 844, light and dark, for four rounds.
3. **Red and blue** (`scripts/color_balance.py`, as README's look check): 344 screenfuls of both worlds, desktop and phone, light and dark, taken as a person scrolling sees them (the map stays in place on a desktop): none over 3 times; the worst 2.4 (a phone's own view of today's world, with "Create your local group").
4. **Clicked through** in Playwright's Chromium, Firefox and WebKit, the same way in each (`/tmp/pfp-map/b3-scratch/xb.py`, while it is there): hover on "You", a state, a dot, a group, an event; a click on "You" and on "See what's near you"; Back; two interests and the hours picked, the drop-down staying open, closing on Escape and on a click beside it; the switch; a state with filters and shading carried along; `/people` with a filter; a profile. No console error. Firefox and Safari did report one before: a hit circle's radius differed from the server's in its fifteenth digit, so sizes are now given to a hundredth (`px` in `components/map-view.tsx`).
5. **Without scripts** (Chromium, JavaScript off): the map, the shading, the drop-down and the button "Filter" work.
6. **The review** (2026-11-29, after the rework): both worlds as all six viewers, at five window sizes, light and dark, in Chromium, Firefox and WebKit; the keyboard, reduced motion, JavaScript off, a 2-second line, resizing, clicks and Back during a zoom, a failed chunk, signed out and outside the hub; every number of both worlds against the database (`/tmp/pfp-map/r4/numbers.ts`, while it is there: the states and districts, each ring's people against the members whose ZIP code's centre lies within 50 miles, signups, steps of 5). Its findings: the vault's `hub map prototype, review.md`.
7. **The production build** (`npm run build`, `next start`) on the future's world, under the page's Content-Security-Policy: "You", the shading's fills and the legend's bar (both `style` attributes), the filters, a click on a state, `/people`: no console error or warning.
8. **Brought to the Spec** (2026-11-29, the vault's item `bring the hub map to its Spec`; the scripts are in `/tmp/pfp-map/s5/`, while it is there). Both worlds, on a desktop (1440 by 900) and a phone (390 by 844), light and dark, looked at view by view: the US, a state, a group's and an event's view and the viewer's own, in dots and shaded.
   1. **The numbers against the database** (`mapnumbers.py` on `dump.ts`, which does the arithmetic itself: its own distances, steps of 5, order, shares and fills): as each of today's three viewers and its member in Puerto Rico, and as each of the future's three, 3,887 checks without a mismatch: the US's members, local groups and signed up; every dot and its number, which dot is the viewer's and where it leads; every person of the US's list, row by row through "Show 50 more" to the end, with town, miles and order; the fill and the hover of each of the 51 states, and of every district of the three states with most members; the people of those states, of the viewer's own view and of two town areas' views; three profiles' miles each. Again with the future's 4,354 signups made members (4,754 members): 4,771 checks, the lists then compared up to their 508 rows.
   2. **The keyboard** (`keys.py`, both worlds; Chromium, and the focus after a selection in Firefox and WebKit too): Tab reaches "Skip the map" before any link of the map, Enter on it puts the focus on the panel's title, and the next Tab is in the panel; Enter on a state, a dot, the viewer's own dot and a row of the panel each puts the focus on the title, which names the new view; the switch and the filters keep it; a first load moves nothing; a click moves it without a frame and without scrolling; "Show 50 more" puts it on the first new row, the page in place.
   3. **Firefox, WebKit and Chromium**, desktop and phone, six views each: no console error (no size of the new marks differs from what the server drew). **Without scripts**: the viewer's own dot and its pill, the skip link, "Show 50 more" and the shading work.
   4. **A slow page** (2 seconds): the panel is dimmed from 0.2 seconds after the click until the page comes. **An event abroad and a cancelled one**, added to the future's fixture under the running server: the first is listed for the US with its venue, without a flag or a view, the second nowhere.
   5. **Not run**: `scripts/color_balance.py` (no colour was added), `scripts/walkthrough.py` and `npm run smoke` (11.4), the production build, a real phone, a screen reader.
