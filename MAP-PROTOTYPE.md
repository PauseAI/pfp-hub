# The map page: the prototype

Branch `map-prototype`, worktree `pfp-hub-map`. Nothing here is merged or deployed; `README.md` and `CLAUDE.md` are not updated, so this file is the only description. It is built to the Spec of the shared vault's task `projects-tasks-notes/improve pfp hub/add a events and groups map.md` ("the Spec" below; its sections are cited by their titles), which Simon decided on 2026-11-29 after he saw the first version, but for the four points of 11.13, where the Spec has moved on since. The older merged spec (`other-files/hub map prototype 2026-11-29/hub map prototype, merged spec.md`, once `/tmp/pfp-map/merged-spec.md`) is superseded: nothing here follows it where the two differ.

Whoever implements the page for real reads the Spec, then section 11 here, which says what has to go, change or be added before a merge.

How it came about: two agents built the first version (the boundary data and its generator, the geometry, the counts, the events, two invented worlds; then the page as it is drawn and moves), a third reviewed it in part, and a fourth reworked it to the Spec on 2026-11-29: `origin/main` merged in, the map about members, the shading per million residents, "You", the ring around a point alone, the people's filters, `/people` leading here. A fifth reviewed that the same day, made the Spec's amendment on members without a ZIP code, and fixed what was clearly broken; its findings, with what is still open and the points for Simon, are the vault's `other-files/hub map prototype 2026-11-29/hub map prototype, review.md`.

## 1. Run it

The worktree has its own stack in `.env` (not in git): Postgres on 5496, the tests' on 5497, the hub on http://localhost:3496.

```sh
npm run local -- --world today     # production's aggregates of 2026-11-29, invented people
npm run local -- --world future    # 5,000 signed up, 400 members, 40 local groups, 12 events
npm run local                      # the standard seed, untouched
```

1. Each world has a database of its own beside the seed's (`pfp_hub_today`, `pfp_hub_future`, made on first use), so nothing overwrites anything. The command fills it anew (`-- --keep` leaves it), prints whom to look as with a sign-in link each, and starts the hub. **Switching worlds** is stopping the one (Ctrl-C) and starting the other: 6 seconds to "Ready", the first page a few more.
2. **Looking as someone**: any page opens signed in as the world's first viewer. Another one: their printed link in a private window (it works once; a fresh one: `DATABASE_URL=postgresql://postgres:postgres@localhost:5496/pfp_hub_<world> npm run sign-in-link -- <address>`), or start with `LOCAL_SIGN_IN_AS=<address> npm run local -- --world <world> --keep`.

| World | Address | What their map shows |
| --- | --- | --- |
| today | `new-york@world.example` | A trial member in Manhattan (10025), the one member within 50 miles (15 signed up there). Their own view: "No local group within 50 miles." with "Create your local group"; the rally at Union Square 4 miles off. |
| today | `dc@world.example` | The member in DC, who leads "DC for a Pause", the one local group: it stands first in their own view, with "Lead". |
| today | `admin@world.example` | An admin without a ZIP code: no mark "You", "Add your ZIP code" where "See what's near you" stands; `/map/you` leads to `/map`; last in the US's list of people, marked "You", and in no other list. |
| future | `nearby@world.example` | A trial member in Minneapolis, in no group: 7 members within 50 miles, "Minneapolis for a Pause", forming, 1 mile off, with Join, first in their own view. |
| future | `far@world.example` | A member in Elko, Nevada, the one member (and the one signup) within 50 miles: "Create your local group", the nearest event 509 miles off. |
| future | `admin@world.example` | An admin, in Chicago. |

3. The worlds' numbers (tested in `scripts/map-worlds.test.ts`). **today**: 333 people; 99 signed up as the map counts (a confirmed address or a place in the hub, and a ZIP code in a state), per state as production's table; 1 more confirmed with a ZIP code in Puerto Rico, which the map does not have; 230 unconfirmed, 64 of them in the Manhattan ZIP code 10027; 9 in the hub, the map's members: 6 with a ZIP code (NY 1, IL 2, MA 1, DC 1, MI 1), 3 without; 59 at the door; 1 established local group in DC, 2 national teams; the events of the fixture. So today's map says "9 members · 1 local group", below it "102 signed up" (the 99 and the 3 members without a ZIP code), and has six dots: New York, Chicago, Evanston, Boston, Ann Arbor, Washington. That is the honest picture. **future**: 5,000 signed up, 70 to 80 in 100 of them within 25 miles of the middle of one of the 50 largest metropolitan areas; 400 of them members; 40 local groups in the town areas with most members (15 established, 25 forming), each in its town as a group created in the hub is (2.9); 12 upcoming events from the day of seeding on, 8 in person, whose "RSVP on Luma" links lead to pages Luma does not have.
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
   2. **Shading**: each state, and each district the view draws, is filled by its members per million residents (`share`): ink in paper, without steps, by the logarithm of the share, from the smallest share the view shades to the largest (`scaleOf`, `shadeOf`, `shadeFill` in `lib/map-shapes.ts`; 14 in 100 ink at the smallest, 86 at the largest). An area without a member stays plain land. The legend is the scale as a bar with the value at each end and "members per million residents". No dots then, but the selected town area's own; squares, flags and "You" stay. In the dark the fills run from dark to light: more members, more ink, which is light there.
   3. A state's residents are the Census Bureau's Vintage 2025 estimates of July 1, 2025 (`lib/population.ts`, which names the file); a district's are its state's divided by its districts (`residentsOf` in `lib/map.ts`).
6. **What else is drawn.** The states; the districts of the state in view, as hairlines with their numbers: a state's own view, a district's (the selected one a pale blue fill), and around a point the districts of the state the point lies in. In a state's or a district's view the neighbours are faded and stay links, and the state has an ink outline; around a point nothing is faded. A local group is a red square at its town's dot, hollow while it is forming; an in-person event a blue flag with its day ("Dec 5") whose tip ends at the venue. The viewer's own ZIP code is a flag in ink that says **"You"** and opens their own view. A flag stands above its spot, below it where that would cover something, and a pill's height further out where both would (a rally in the viewer's own town stands over "You"); where its spot lies in a dot, it stands clear of the dot on a longer tip.
7. **The ring** of 50 miles is drawn in a point's view alone, around the point, with a faint fill. It is what the panel lists there.
8. **Hover** (a mouse; the keyboard's focus shows the same; a touch has none; a screen reader hears each link's `aria-label`, which says the same, and not the box): a box beside the pointer with the name and the members: a state's or a district's ("Texas · 38 members", with the shading "38 members · 1.2 per million"), a dot's, a local group's own ("Forming local group · 3 members"), "You" with the town and the members within 50 miles, and an event's day, hour and venue. Nothing of signups.
9. **Where a local group stands**: at the centre of its town's area, which is the town area of its ZIP code. Since `origin/main` of 2026-11-29 a group created in the hub has the ZIP code nearest its town's Census point (`createCommunity`), so it stands in the town it names; an older one, or one in a town the Census does not know, has its creator's ZIP code, and stands in that one's town area. Never at the ZIP code itself.
10. **The panel** (`components/map-panel.tsx`): crumbs, the name, the members and the local groups as figures, and below them, smaller, how many signed up: the only place that says it.
    1. **The US**: one compact row, "See what's near you", which opens the viewer's own view (without a ZIP code, "Add your ZIP code"); then Local groups nearest the viewer first, each with Join; Events soonest first, the online ones too; People; States by members.
    2. **A state or a district**: Local groups, Events, People, a state's Districts and its Towns by members.
    3. **A point**: its card (the viewer's own: "Near you" and the town; a town area: town and state; a local group: its name, which opens its page, Forming or Established, town, miles, members, the first line of its description, Join; an event: title, day and time, venue, "RSVP on Luma"); the members within 50 miles and, smaller, how many signed up there; the local groups within 50 miles first, nearest first, each with Join, and where there is none "No local group within 50 miles.", in the viewer's own view with "Create your local group", the only place that offers it (and only to whoever is in no local group: rule 42); the events within 50 miles, or the nearest one, marked; People; the Towns whose centre lies within 50 miles.
    4. A list shows its first rows (3 events or groups, 6 areas, 8 people) and folds the rest ("37 more"; people: "Show all N", `people=all`). Areas and towns have one number, under the head "Members"; areas without a member are names alone in the fold ("No members yet: …"). A list without rows is one quiet line.
11. **People** (Spec, People): the members who live in the area, or within 50 miles of the point (in the US's view every member, those without a ZIP code on the map last), the viewer among them, marked "You"; nearest first, from the viewer in an area's view and from the point in a point's. Two filters in the row of the title: Interests, a drop-down of ten boxes (whoever has every one picked), and hours a week, a select (at least so many). They are a form that sends itself on every change to the view's own address (`FilterForm`), so they apply at once and stay in the address (`interests`, `hours`), and every link of the page carries them, the map's too. The drop-down stays open while one picks; a click or the keyboard's focus beside it, or Escape, closes it, and Escape gives the focus back to its summary. Without scripts a button "Filter" sends them. "Nobody matches these filters." where they leave nobody.
12. **A phone.** Dots at 0.7 of their size; the whole US has no state letters, and where it has more than six marks its events' flags are drawn small, without their day, and the squares smaller; "You" keeps its word. What is too small to tap is in the panel: States, Districts, Towns, Events, Local groups.
13. **`/people`** leads to `/map`, with whatever filters its address had (a redirect in `next.config.ts`); a profile stays at `/people/<id>`, under the tab Map, and its crumb says "Map". Nothing links to the People page any more.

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

Lower case only; anything else is not found, and so is a group the viewer may not see, a hidden one, one without a ZIP code, and an event that is online or over. In the query: `shade=1` (the shading), `interests=<key>` once per interest and `hours=<key>` (the people's filters; `hours=any` is what the form sends for no filter), all carried by every link of the page; and `people=all` (every person of the list), which no link carries on.

## 4. What is where

| File | What |
| --- | --- |
| `lib/projection.ts` | Albers USA: d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written out. `project(lat, lon)`, `insetOf`, `insetOfState`, `ringAround`. Pure: the browser has it. |
| `lib/map-shapes.ts` | Pure, the browser has it: `STATES`, `districtsOf(state, wide?)`, `US_VIEW`, `viewOf`, `zoomOf`, `inView`, `dotRadius`, and the shading: `Scale`, `scaleOf`, `shadeOf`, `shadeFill`, `shareLabel`. |
| `lib/map.ts` | Server only (it loads the ZIP table); hands on all of `lib/map-shapes.ts`. `DISTRICTS`, `PLACES`, `placeById`, `placeOfZip`, `districtOfZip`, `residentsOf`, `spotOfZip`, `spotAt`, `zipAt` (the ZIP code area nearest an event's venue; `nearestZip` of `lib/zip.ts` is main's, of one state), `placesWithin`, `selectionAt`, `mapPath`, `ringOf`, `roundedMiles`, `timeZoneOf`. |
| `lib/population.ts` | Each state's residents, with its source. |
| `lib/people-filter.ts` | The people's two filters: `filterOf` (from the address), `passes`, `filters`, `filterQuery`, `AT_LEAST`. |
| `lib/luma.ts`, `lib/luma-fixture.ics` | The calendar's feed: `parseCalendar`, `upcoming`, `listEvents`. |
| `data/map.ts` | `getMap(person, selection, now?)`: everything the page shows (5). Rule 53 is stated in `data/rules.ts`. `data/profiles.ts`: `listPeople(viewer, own)`, with the viewer for the map. |
| `scripts/generate-map.ts`, `lib/map/` | `npm run generate-map` and its output (7). |
| `scripts/map-worlds.ts`, `scripts/local.ts` | The two worlds, and `--world`. |
| `app/map/[[...at]]/page.tsx` | The page: `sceneOf` picks what the map draws out of `getMap`'s answer (no list of the panel and no number of signups reaches the browser as data), the query, and the layout. |
| `components/map-view.tsx` | The map, a client component: `Frame` (the hover's box and outline), `Scene` (the svg, the flags' and labels' layout), `camera`, `fly`, `flight`, `zoomAhead`. |
| `components/map-panel.tsx`, `components/map-key.tsx` | The panel with the people's filters; the legend with the switch. Server components. |
| `components/filter-form.tsx` | `FilterForm` (People's, reused) and `FilterMenu`, the drop-down: client components. |
| `app/globals.css` | The map's styles, at its end: the colors by role, `map-px`, what fades. |
| `components/hub-frame.tsx` | The tab Map stands where People stood; a page with `tab="people"` (a profile) stands under it; `full`. |
| `next.config.ts` | `/people` to `/map`. `app/people/page.tsx` is untouched and unreachable; `app/people/[id]/page.tsx`: the crumb. |
| `lib/zip.ts` | `pointOfZip`, `milesApart`. `lib/format.ts`: `eventStartLabels`. `lib/env.ts`: `LUMA_CALENDAR_ICS`. |

Every part has a `data-testid`. Tests: `lib/projection.test.ts`, `lib/map.test.ts` (the shading's scale and the residents too), `lib/luma.test.ts`, `data/map.test.ts` (rule 53 and what else the function returns), `scripts/map-worlds.test.ts`, and `getMap`'s line in the table of `data/hub.test.ts` (rule 22). The page, the map's component, the panel and the filters have none: they were checked by looking and by clicking (12). `npm run check` is green: 60 files, 1,110 tests.

## 5. `getMap`'s return type

`getMap(person, selection, now = new Date()): Promise<MapData | null>`. Null for whoever is not in the hub, and for a selection that there is not. The shapes are not in it: the page takes them from `lib/map.ts` (`STATES[code].d`, `districtsOf(state)`), which are nobody's secret.

```ts
type Counts = { members: number; signedUp: number }   // signed up: the members among them; the US's: also the members without a ZIP code on the map
type AreaCounts = Counts & { groups: number }
// A state or a district; `share`: its members per million residents.
type AreaRow = AreaCounts & { code: string; name: string; path: string; share: number }
// A town area with at least one member. No number of signups: rule 53 has none per town.
type Dot = { id: string; name: string; state: string; x: number; y: number; path: string; members: number }

// TeamCard of data/teams.ts (kind: 'local_community' is Forming, 'local_group' Established; place,
// size, lead, role, way: what JoinTeam of components/team-card.tsx takes), on the map.
type MapGroup = TeamCard & { line: string; state: string; x: number; y: number; path: string }

type MapEvent = {
  id: string; title: string
  day: string; time: string      // "Sat, Dec 5", "12:00 PM EST": by the clock at its venue; online, Eastern
  url: string                    // "RSVP on Luma"
  online: boolean
  venue: string | null; state: string | null; x: number | null; y: number | null
  miles: number | null
  path: string | null            // none online
}

// A member. `interests`, `hours`: what the page's filters ask. `you`: the viewer.
type MapPerson = { id; name; standing; isAdmin; leads; interests; hours; town: string | null; miles: number | null; you: boolean }

type AreaPanel = {
  kind: 'area'; name: string; counts: AreaCounts
  groups: MapGroup[]             // nearest the viewer first
  events: MapEvent[]             // soonest first; for the US the online ones too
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
  you: { town; spot; members; path } | null  // the viewer's own ZIP code: "You"; members: within 50 miles
  canCreate: boolean                         // "Create your local group" is theirs (rule 42)
  panel: AreaPanel | PointPanel
}
```

1. **Miles**: in an area's lists and on a point's card they are from the viewer's own ZIP code (the page says "34 mi from you"); in a point's lists from the point ("35 mi"). A person's miles from a point that is not the viewer's own are rounded to steps of 5, the viewer's own too, and the list is sorted by the rounded miles, so the order tells no more. Who is within 50 miles is decided by the exact distance. A group's and an event's miles are exact: their spots are public.
2. **`you`** is null without a ZIP code on the map. It never holds a district.
3. **`people`** is the whole, unfiltered list; the page filters it (`passes`), shows 8 and "Show all N".
4. **The scale** of the shading is not in it: the page takes it from the shares of `states` and `districts` (`sceneOf`).
5. Sizes on the screen: the shapes, the ring and every position are in the frame's units; a mark is drawn in pixels (2.4).

## 6. Events

`LUMA_CALENDAR_ICS` is the feed's address (PFP's: `https://api.lu.ma/ics/get?entity=calendar&id=cal-XeW2m73s6p0QXko`); read at most every 15 minutes, kept on a failure, one line in the log. Without it, the fixture: the feed of 2026-11-29 with the `ORGANIZER` lines and "Hosted by …" taken out (the feed names its hosts; the repository must not). To make it anew: fetch the feed into an empty folder outside the repository, drop every `ORGANIZER` line and cut "Hosted by …" from the end of each `DESCRIPTION` (`/tmp/pfp-map/b1-scratch/make-fixture.py <cal.ics> lib/luma-fixture.ics` does both, while it is there); `lib/luma.test.ts` holds the fixture against both and names its events, so the tests change with it. Prototype-only: `LUMA_FIXTURE` names another fixture file (the future's, written to `tmp/` when its world is seeded).

## 7. The generated files, and what the pages weigh

`npm run generate-map` (7 seconds with the downloads kept, `-- --dir <folder>`; 45 MB of them otherwise): Census cartographic states 2025 (1:20,000,000 for the outlines, 1:500,000 to clip to the shoreline), TIGER/Line 2026 districts of the 120th Congress, and the 2010 ZIP code populations that `generate-zip-towns` uses. mapshaper 0.6.121 runs through `npx`: no dependency was added. It writes `lib/map/`, 4.5 MB in git, the same on every run. The states' residents are not its work: `lib/population.ts` is copied by hand (11.9).

| File | Raw | Gzipped | Who gets it |
| --- | --- | --- | --- |
| `states.json`: 51 outlines to 0.1 unit, bounds, a label's spot, `wide` | 33.0 KB | 12.4 KB | The browser, with the page's script. |
| `districts/<state>.json`: the districts to 0.01 unit (150 m; Alaska 450 m), and the state's outline of the same lines | 2,730 KB in 51 files; TX 252, CA 217, AK 132, FL 104 | 680 KB; TX 70, CA 59, AK 35, FL 28 | The browser, once per state: for a district's view, a small state's, a point's own state, and the states around a point. |
| `districts-wide/<state>.json`: the same simplified to 400 m (Alaska 1,200 m), for the 42 states whose own view is zoomed in less than 8 times | 1,083 KB in 42 files; TX 103, CA 97, FL 45, AK 44 | 300 KB; TX 33, CA 30, FL 12, AK 15 | The browser, once per state: for the whole state's view. |
| `places.json`: 861 town areas | 101.4 KB | 25.6 KB | The server. |
| `zips.json`: 33,641 ZIP code areas' districts, 891 regions' town areas | 404.7 KB | 86.0 KB | The server. |

The pages' HTML as the dev server sends it (2026-11-29, after the rework):

| Page | today | future |
| --- | --- | --- |
| `/map` | 158 KB, 35 KB gzipped | 425 KB, 64 KB |
| `/map/ny` | 163 KB, 37 KB | 323 KB, 59 KB |
| `/map/tx` | 234 KB, 65 KB | 431 KB, 90 KB |
| `/map/ny-12` | 182 KB, 46 KB | 303 KB, 64 KB |
| `/map/you` | 195 KB, 51 KB | 328 KB, 67 KB |

1. Lighter than the first version where there are fewer dots (the future's `/map` was 96 KB gzipped: about 600 dots of signups then, 216 of members now), heavier around a point, whose view now carries the districts of its state (today's `/map/you` was 41 KB).
2. **A click** fetches the page's answer and, once per state, its shapes (Texas's wide districts: 33 KB gzipped).
3. **What remains.** A first load sends a state's districts twice, once in the HTML and once in the script's chunk. Every view carries every dot and mark of the country, so that the zoom has them on its way; the cure is to send only what is near the view and let the browser keep the rest. A district's file holds every border twice (once per neighbour); a topology would halve it.

## 8. Decisions where the Spec is silent

The Spec's own decisions are not repeated here. These are the page's, each the simplest reading.

1. **The projection is in the repository** (`lib/projection.ts`), not mapshaper's: the generator and the server project with the same function, so an event's coordinates and the ring are exact. A ZIP code's position is `spotOfZip` (its internal point from `lib/zip-centroids.json`, projected).
2. **A town area's name** is the town that holds most of its region's people. Its centre is the middle, by people, of that town's ZIP code areas within 40 miles of the largest. Regions of the same town and state within 40 miles are one town area (New York is 10 regions). The 2 regions of one ZIP code area alone are counted with the nearest town area of their state, so that no count is one ZIP code's.
3. **On the map** is a ZIP code of the 50 states and DC. A member with a ZIP code of a territory, or of no region the Census knows, is one without a ZIP code (Spec, Terms, 1): in the US's numbers and last in its list, with the town People said ("San Juan, PR"), and without miles; whoever else has one counts nowhere. So the US's numbers are the states' and those members'.
4. **A district for a ZIP code without an area of its own** is the one at its region's middle. A ZIP code area across a state line whose internal point lies in the next state is counted in its region's district, of its own state.
5. **The shading's scale is one per view**: over all 51 states and the districts the view draws. So a state has the same fill in every view unless a district it draws lies outside the states' range (Texas's districts stretch the future's scale from 3.5 to 3.6). In a state's view the neighbours are faded all the same.
6. **Around a point the districts of its state are drawn with the dots too**, not only with the shading: one map, whatever the switch. A click on that state's land then opens a district, as in the state's own view; a neighbour's opens the neighbour.
7. **"You" is a flag**, as an event's, in ink. The legend does not explain it: it says what it is.
8. **What a hover says of what has no members of its own**: "You" says the members within 50 miles; an event says its day, hour and venue; a local group its own members.
9. **The towns of a point's list** are the town areas whose centre lies within 50 miles, each with all its members: the dots in the ring. Their numbers need not sum to the ring's, which counts by ZIP code (5 in 100 people live over 50 miles from their own town area's centre).
10. **Towns are a state's and a ring's, not a district's**: a town area is no part of a district, and its number would exceed the district's.
11. **The lists of areas and towns show members alone.** How many signed up stands in the head of the panel and nowhere else, as the Spec says ("a number in the panel and nothing else"); so the US's list no longer says where signups cluster.
12. **The viewer's own row** has no miles in their own and an area's view; in another point's view it has the point's, rounded like everybody's.
13. **A point's crumbs** are the US and its state, the viewer's own too.
14. **A local group's name opens its page** in its own view; the first version's link "Group page" is gone, since the Spec's card has none.
15. **Folds, quiet lines**: events and local groups show 3, areas 6, then "N more" (a `<details>`). "No local groups or events here yet.", "No local group here yet.", "No events here yet.", "No members here yet.", "No other local group within 50 miles.", "No events yet." The Spec's own lines are as it has them.
16. **The colors.** A dot is ink, the shading ink (a map shaded blue reads as an election map), "You" ink; a local group red, an event blue. "See what's near you" is blue with a red arrow; the callout of the viewer's own view pairs a blue title with its red button. Join in a list is the small ink button; red only as a view's main action (a group's own Join, "RSVP on Luma" in an event's own view, "Create your local group").
17. **In lists a venue is its first words** ("Union Square Park"); the event's own view has the whole address.
18. **Only the inset in view** is drawn in a zoomed view (Alaska and Hawaii lie below the Southwest in the frame). A large state's neighbours are the coarse outlines, which do not meet the state's own fine outline exactly: slivers of a few pixels along the border.
19. **The zoom begins before the page answers.** If the page then fails, the map stays where it flew while the panel shows the old selection, until the next click.
20. **Hawaii** is hit anywhere in its bounds in the whole US's view.
21. **`people=all` is not carried on**: a change of the filters or of the view shows the first 8 again.
22. **A state's districts that the browser cannot fetch** (a lost connection) leave the state drawn without them until the page is loaded again; the panel still lists them (`districtsOf`).

## 9. Prototype-only

Each is marked `PROTOTYPE:` in the code (`grep -rn PROTOTYPE app components lib scripts next.config.ts`): the two worlds (`scripts/map-worlds.ts`, its test, `--world` in `scripts/local.ts`); `LUMA_FIXTURE` in `lib/luma.ts`; and that `/people` is redirected in `next.config.ts`, temporarily, with the People page's code still behind it. This file is prototype-only too. The switch between dots and shading is not: both are the page's.

## 10. Known to be wrong, or unfinished

1. **A shaded district can tell a member where they were counted.** In their own view, a viewer who is the only member around sees one district filled: theirs, as the page counted it, right or wrong (3). So does a state's Districts list where they are its only member (today's New York viewer: "NY-13 · 1"). The page still never says it in words.
2. **Small numbers make large shares.** One member in a district is 1.3 per million, the top of today's scale; today's darkest area is DC (1.4), a speck on the whole US. The scale follows the data and will settle as the numbers grow.
3. **A district's count is wrong for some people** (6 to 9 in 100, by the Spec's own figure): a ZIP code belongs to the district that holds its centre.
4. **A local group's miles** are from its town area's centre, where it is drawn; Teams measures from the group's ZIP code. The two can differ near 50 miles, less since main places a new group at the ZIP code nearest its town.
5. **Town names** come from `lib/zip-towns.json` and are a census place's: in New Jersey and Pennsylvania some are a neighbourhood's ("Vista Center, NJ" for Jackson).
6. **Dots cover dots** in the whole US of the future's world; a state's or a point's view, and the panel's Towns, part them. A flag's long tip crosses the dot it stands clear of, and "You" in a large dot of one's own town reads less clearly than beside it.
7. **State lines run through water**: the states' shapes include rivers and bays, so Manhattan's districts show no water between them and New Jersey. A city's district at its own view is angular: its lines are simplified to 150 m.
8. **Before the browser has run the script** (a slow phone, no JavaScript) the marks' sizes are the stylesheet's guess from the window's width, and names and flags are laid out for a desktop: on a phone some then overlap until the script measures.
9. **A phone's whole US** is crowded in the future's world (216 dots, 40 squares, 8 flags on 390 by 244 pixels), and in today's its six dots are 5 pixels wide.
10. **A tall state is small**: every view has the frame's proportions (975 by 610), whatever the window's.
11. **Labels are measured by a rule of thumb** (6.5 pixels a letter), not by the browser.
12. **The hover's box can cover marks** beside the pointer, and the open drop-down covers the people it filters.
13. **The two filters do not look alike**: Interests is drawn by the page, the hours are the browser's own select.
14. **While a click's page is on its way** nothing but the zoom says so.
15. **The build warns** of dynamic file access in `lib/luma.ts`: `LUMA_FIXTURE`, which goes (11.2).
16. **The dev server can reload in a loop** after the source changed while it was down (1.5).
17. **Weight**: 7.3. At 4,754 members (the future world's signups made members) `/map` is 635 KB of HTML (96 KB gzipped, 677 dots), and `/map?people=all` 15 MB: every member's row.
18. **The keyboard**: the map's links come before the panel (316 tab stops in the future world's whole US), and the focus is lost on every selection (the page below `/map` remounts per path).

## 11. For whoever implements it for real

What has to go, change or be added before this can be merged. `npm run check` is green on the branch; `scripts/walkthrough.py` and `npm run smoke` were not run and the first will fail (4).

1. **Start from `origin/main`.** The branch has main of 2026-11-29 merged in (`c226eec`); main moves daily. The page's own files (section 4) carry over as they are; what follows is around them.
2. **The worlds go**: `scripts/map-worlds.ts`, `scripts/map-worlds.test.ts`, `--world` and `startWorld` in `scripts/local.ts`, `LUMA_FIXTURE` in `lib/luma.ts` (and with it the build's warning), this file. Until then they are how the page is looked at; the standard seed has to take their place (4).
3. **The fixture and the live feed.** `LUMA_CALENDAR_ICS` has to be set in Railway's variables and gets a line in README (`.env.example` has one). Without it the hub reads `lib/luma-fixture.ics`, in production too: decide whether production without the variable shows no events instead (simplest: the fixture only outside production). The fixture is the feed of 2026-11-29; its last event is on 2026-12-09, after which a local run shows none. The tests pin their own `now`, so they hold.
4. **The standard seed and the walkthrough** (CLAUDE.md, rule 5). `scripts/world.ts` needs the map's people: members with ZIP codes in several towns and states, a viewer with a local group within 50 miles and one without, one without a ZIP code, somebody who only signed up, a forming and an established group; `CAST` in `scripts/seeding.ts` and `scripts/seeding.test.ts` hold them. `scripts/walkthrough.py` gets the map's pages (`PAGES`, `checks`): the US, a state, a district, each kind of point, the shading, the filters, at both widths, light and dark, with `scripts/color_balance.py` on them; and loses People's: it opens `/people` in a dozen places (its `PAGES`, the filters' checks around line 1400, a link named "People" at 2271), all of which now land on `/map`.
5. **The People page goes.** Delete `app/people/page.tsx`; make the redirect permanent (or a page that redirects, as `app/p/[id]/page.tsx` does); `listPeople` then has one caller, the map, and loses its `own`; `lib/people-filter.ts` is the filters' one home (the People page has its own copy, which goes with it); `FilterForm` stays, the map uses it; `TagPicker` and `Choice` stay (the application uses them). A profile's `tab="people"` becomes `tab="map"` and the `Tab` type loses `'people'`. Texts that send people to People: the seed's and production's quest of a local community tells its members to look there; the redirect carries them, the words should say Map.
6. **README and `CLAUDE.md`**: the routes below `/map` and the query; rule 53 as `data/rules.ts` now states it, and rule 6's "People"; the map's files in Layout (`components/`: two more client components, `map-view.tsx` and `FilterMenu`; `lib/`: `map.ts`, `map-shapes.ts`, `projection.ts`, `population.ts`, `people-filter.ts`, `luma.ts`); `npm run generate-map`; README's "People and Resources" rewritten for the map; the look check; the UI lines the page adds (rule 5's list of texts): "See what's near you", "Add your ZIP code", "No local group within 50 miles.", "members per million residents", the quiet lines of 8.15.
7. **Tests to add**: the page's query (`filterOf` and `filterQuery` have none of their own; `passes` neither), the panel's order and lines, the map's component. Each access rule has its test (rule 53: `data/map.test.ts`).
8. **Decide with Simon** what section 10 leaves open, first of all 10.1 (a shaded district in one's own view); and 8.11 (whether the core team needs signups per state in a list).
9. **The residents** (`lib/population.ts`) are the Census's estimates of July 2025, copied by hand from its file; a new vintage comes each December. If that is to be the generator's work, `scripts/generate-map.ts` can fetch the file as it fetches the others.
10. **Cost.** `getMap` reads every person of the hub and every count on each request, and the browser gets every dot of the country. Fine at 400 members; at some thousands, count once a minute and send what is near the view (7.3).
11. **No schema change**: the page needs no migration.
12. **The review's open findings** (the vault's `hub map prototype, review.md`, beside the screenshots): what it did not fix, each with what to do, and the design points it put to Simon (first of all whether "miles from you" are rounded too, and 10.1).
13. **Where the Spec has moved on since this code** (Simon's second look on 2026-11-29, and two recommendations that hold unless he says otherwise; the task note, Notes, "To put it on the hub", 2). The code does not follow yet in four points:
    1. "You" is the viewer's own dot, drawn differently and saying "You", not a flag at their ZIP code beside it (Spec, The map, 3). With shading on, "You" stands at the town's centre.
    2. The shading's scale is fixed in the code, set so that a state with one member is already clearly shaded and for about 35 members in all, and raised by hand as the hub grows (Spec, The map, 4.2). Here it runs from the smallest share on the map to the largest (8.5).
    3. People show the first 8, then "Show 50 more", never everyone at once (Spec, People, 4). Here "Show all N" lists them all.
    4. A person's miles are in steps of 5 from the viewer's own ZIP code too, on the map and on the profile, and lists are ordered by the rounded miles (Spec, Access and privacy, 4). Here only miles from another point are rounded.

## 12. Proof

1. **Screenshots for Simon**, of the page as it is: the vault's `other-files/hub map prototype 2026-11-29/`, twelve files whose names begin with "hub map prototype, ": 01 the US today, the mouse on "You"; 02 the US in the future's world; 03 the US shaded, the mouse on Texas; 04 and 05 Texas with its districts, in dots and shaded; 06 a district; 07 and 08 the viewer's own view with a local group nearby and without one; 09 a local group's view and 10 an event's, shading on; 11 the people's filters in use, in dark mode; 12 a phone: the US, the viewer's own view, a local group's view shaded in the dark.
2. **Looked at**: both worlds as each of their three viewers, at 1440 by 900 and 390 by 844, light and dark, for four rounds.
3. **Red and blue** (`scripts/color_balance.py`, as README's look check): 344 screenfuls of both worlds, desktop and phone, light and dark, taken as a person scrolling sees them (the map stays in place on a desktop): none over 3 times; the worst 2.4 (a phone's own view of today's world, with "Create your local group").
4. **Clicked through** in Playwright's Chromium, Firefox and WebKit, the same way in each (`/tmp/pfp-map/b3-scratch/xb.py`, while it is there): hover on "You", a state, a dot, a group, an event; a click on "You" and on "See what's near you"; Back; two interests and the hours picked, the drop-down staying open, closing on Escape and on a click beside it; the switch; a state with filters and shading carried along; `/people` with a filter; a profile. No console error. Firefox and Safari did report one before: a hit circle's radius differed from the server's in its fifteenth digit, so sizes are now given to a hundredth (`px` in `components/map-view.tsx`).
5. **Without scripts** (Chromium, JavaScript off): the map, the shading, the drop-down and the button "Filter" work.
6. **The review** (2026-11-29, after the rework): both worlds as all six viewers, at five window sizes, light and dark, in Chromium, Firefox and WebKit; the keyboard, reduced motion, JavaScript off, a 2-second line, resizing, clicks and Back during a zoom, a failed chunk, signed out and outside the hub; every number of both worlds against the database (`/tmp/pfp-map/r4/numbers.ts`, while it is there: the states and districts, each ring's people against the members whose ZIP code's centre lies within 50 miles, signups, steps of 5). Its findings: the vault's `hub map prototype, review.md`.
7. **The production build** (`npm run build`, `next start`) on the future's world, under the page's Content-Security-Policy: "You", the shading's fills and the legend's bar (both `style` attributes), the filters, a click on a state, `/people`: no console error or warning.
