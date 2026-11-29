# The map page: the prototype's foundation

Branch `map-prototype`, worktree `pfp-hub-map`. For the agent who makes the page look and behave well, and has read the merged spec (`/tmp/pfp-map/merged-spec.md`) but none of this work. Nothing here is merged or deployed; `README.md` and `CLAUDE.md` are not updated yet (that comes after Simon's feedback), so this file is the only description.

What exists: the boundary data and its generator, the geometry, the counts and their access rule, the events, two invented worlds, and a plain page at `/map` and below that draws the real geometry in the right view for each selection and lists everything the panel has, with working links. What does not: animation, hover beyond a `<title>`, a phone layout, the wide frame, a legend, any design.

## 1. Run it

The worktree has its own stack in `.env` (not in git): Postgres on 5496, the tests' on 5497, the hub on http://localhost:3496. The ports the task named (5466, 5467, 3466) were taken by the worktree `pfp-hub-standing`.

```sh
npm run local -- --world today     # production's aggregates of 2026-11-29, invented people
npm run local -- --world future    # 5,000 people, 400 in the hub, 40 local groups, 12 events
npm run local                      # the standard seed, untouched
```

1. Each world has a database of its own beside the seed's (`pfp_hub_today`, `pfp_hub_future`, made on first use), so nothing overwrites anything. The command fills it anew (`-- --keep` leaves it), prints whom to look as with a sign-in link each, and starts the hub. **Switching worlds** is stopping the one (Ctrl-C) and starting the other: 6 seconds to "Ready", the first page a few more.
2. **Looking as someone**: any page opens signed in as the world's first viewer. Another one: their printed link in a private window (it works once; a fresh one: `DATABASE_URL=postgresql://postgres:postgres@localhost:5496/pfp_hub_<world> npm run sign-in-link -- <address>`), or start with `LOCAL_SIGN_IN_AS=<address> npm run local -- --world <world> --keep`.

| World | Address | What their map shows |
| --- | --- | --- |
| today | `new-york@world.example` | A trial member in Manhattan (10025): no local group within 50 miles, "Create your local group", the rally at Union Square 4 miles off. |
| today | `dc@world.example` | The member in DC, who leads "DC for a Pause", the one local group. |
| today | `admin@world.example` | An admin without a ZIP code: "Add your ZIP code" in Near you's place; `/map/you` leads to `/map`. |
| future | `nearby@world.example` | A trial member in Minneapolis, in no group: "Minneapolis for a Pause", forming, nearby, with Join. |
| future | `far@world.example` | A member in Elko, Nevada: "1 signed up within 50 miles · 1 in the hub" (themself), no group, the nearest event 500 miles off. |
| future | `admin@world.example` | An admin, in Chicago. |

3. The worlds' numbers (tested in `scripts/map-worlds.test.ts`). **today**: 333 people; 99 counted on the map, per state as production's table; 1 more confirmed with a ZIP code in Puerto Rico, which the map does not have (production's per-state table sums to 99 of its 100, so one of the 100 has no state); 230 unconfirmed, 64 of them in the Manhattan ZIP code 10027; 9 in the hub (NY 1, IL 2, MA 1, DC 1, MI 1, 3 without a ZIP code, one of those the admin); 59 at the door (23 applied, 36 onboarded); 1 established local group in DC, 2 national teams; the events of the fixture. So today's map says "99 signed up · 6 in the hub · 1 local group". **future**: 5,000 counted, 70 to 80 in 100 of them within 25 miles of the middle of one of the 50 largest metropolitan areas; 400 in the hub; 40 local groups (the 15 in the places with most hub members established, 25 forming); 12 upcoming events from the day of seeding on, 8 in person, whose "RSVP on Luma" links lead to pages Luma does not have.
4. Today's events are the fixture's, and real: the last one is on 2026-12-09. From 2026-12-10 the world "today" has no event unless the fixture is made anew (5).

## 2. The paths below `/map`

`app/map/[[...at]]/page.tsx`. `selectionAt` and `mapPath` of `lib/map.ts` turn one into the other; all are pages of the hub for `lib/links.ts` (`isHubPage`), so signing in leads back to them.

| Path | Selection | View |
| --- | --- | --- |
| `/map` | `{ kind: 'us' }` | The frame, `0 0 975 610`. |
| `/map/ny` | `{ kind: 'state', state: 'NY' }` | The state's bounds, with a margin. |
| `/map/ny-12`, `/map/ak-al` | `{ kind: 'district', district: 'NY-12' }` | The district's bounds. A state's one district is `<state>-al`, "Alaska at large". |
| `/map/you` | `{ kind: 'you' }` | The ring around the viewer's own ZIP code. |
| `/map/places/asheville-nc` | `{ kind: 'place', id }` | The ring around the place's centre. |
| `/map/groups/<slug>` | `{ kind: 'group', slug }` | The ring around the group's place's centre. |
| `/map/events/<id>` | `{ kind: 'event', id }` | The ring around the venue. `id` is Luma's before the `@`: `evt-7bHePD5a0jGCxex`. |

Lower case only; anything else is not found, and so is a group the viewer may not see, a hidden one, one without a ZIP code, and an event that is online or over. Two things ride in the query, not the path: `people=all` (every person of the panel, not the first 8) and, prototype-only, `shade=1`.

## 3. What is where

| File | What |
| --- | --- |
| `lib/projection.ts` | Albers USA: d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written out (it matches d3-geo to 1e-13). `project(lat, lon)`, `insetOf`, `insetOfState`, `ringAround`. Pure, no data: a client component may import it. |
| `lib/map.ts` | Server only (it loads the ZIP table). `STATES`, `DISTRICTS`, `districtsOf(state)` (a state's district file, read on demand), `PLACES`, `placeById`, `placeOfZip`, `districtOfZip`, `spotOfZip`, `spotAt` (an event's coordinates), `nearestZip`, `placesWithin`, `selectionAt`, `mapPath`, `US_VIEW`, `viewOf`, `zoomOf`, `inView`, `ringOf`, `dotRadius`, `SHADES`, `shadeOf`, `roundedMiles`, `timeZoneOf`. |
| `lib/luma.ts`, `lib/luma-fixture.ics` | The calendar's feed: `parseCalendar`, `upcoming`, `listEvents`. |
| `data/map.ts` | `getMap(person, selection, now?)`: everything the page shows (4). Rule 53 is stated in `data/rules.ts`. |
| `scripts/generate-map.ts`, `lib/map/` | `npm run generate-map` and its output (6). |
| `scripts/map-worlds.ts`, `scripts/local.ts` | The two worlds, and `--world`. |
| `app/map/[[...at]]/page.tsx`, `components/map-view.tsx`, `components/map-panel.tsx` | The plain page: yours to replace. Every part has a `data-testid`. |
| `components/hub-frame.tsx` | The tab Map stands where People stood; a page with `tab="people"` (People, a profile) stands under it. `app/people/page.tsx` is untouched. |
| `lib/zip.ts` | New: `pointOfZip`, `milesApart`. `lib/format.ts`: `eventStartLabels`. `lib/env.ts`: `LUMA_CALENDAR_ICS`. |

Tests: `lib/projection.test.ts`, `lib/map.test.ts`, `lib/luma.test.ts`, `data/map.test.ts` (rule 53 and what else the function returns), `scripts/map-worlds.test.ts`, and `getMap`'s line in the table of `data/hub.test.ts` (rule 22). `npm run check` is green: 57 files, 1,035 tests.

## 4. `getMap`'s return type

`getMap(person, selection, now = new Date()): Promise<MapData | null>`. Null for whoever is not in the hub, and for a selection that there is not. The shapes are not in it: the page takes them from `lib/map.ts` (`STATES[code].d`, `districtsOf(state)`), which are nobody's secret.

```ts
type Counts = { signedUp: number; inHub: number }
type AreaCounts = Counts & { groups: number }
type AreaRow = AreaCounts & { code: string; name: string; path: string } // a state or a district
type Dot = Counts & { id: string; name: string; state: string; x: number; y: number; path: string }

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

type MapPerson = { id; name; standing; isAdmin; leads; town: string | null; miles: number | null }

type AreaPanel = {
  kind: 'area'; name: string; counts: AreaCounts
  events: MapEvent[]             // soonest first; for the US the online ones too
  groups: MapGroup[]             // nearest the viewer first
  below: { title: 'States' | 'Districts'; rows: AreaRow[] } | null   // by count; none of a district
  people: MapPerson[]            // who lives in it, nearest the viewer first; all of them
}

type PointPanel = {
  kind: 'point'; of: 'you' | 'place' | 'group' | 'event'; name: string
  group: MapGroup | null; event: MapEvent | null    // the card's, with miles from the viewer
  spot: Spot; ring: Ring         // Ring: { d, box, x, y }
  near: Counts                   // within 50 miles
  groups: MapGroup[]             // the others within 50 miles, nearest first
  events: MapEvent[]             // the others within 50 miles, soonest first
  nearestEvent: MapEvent | null  // only where `events` is empty
  people: MapPerson[]            // everyone in the hub with a ZIP code, nearest the point first
}

type MapData = {
  selection: Selection
  view: ViewBox                              // { x, y, width, height }, in the frame's proportions
  crumbs: { name: string; path: string }[]   // the areas above; none for the US
  us: AreaCounts
  states: AreaRow[]                          // all 51, by name
  state: string | null                       // whose districts are drawn (a state's view, a district's)
  districts: AreaRow[] | null                // that state's, in their order
  dots: Dot[]                                // every place where somebody is counted
  largest: number                            // for dotRadius(count, largest)
  groups: MapGroup[]                         // every local group, as a mark
  events: MapEvent[]                         // every upcoming event in person, as a mark
  you: { town; spot; ring; near: Counts; group: MapGroup | null; path } | null
  canCreate: boolean                         // "Create your local group" is theirs (rule 42)
  panel: AreaPanel | PointPanel
}
```

1. **Miles**: in an area's lists, in `you` and on a point's card they are from the viewer's own ZIP code (the page says "34 mi from you"); in a point's lists from the point ("35 mi"). A person's miles from a point that is not the viewer's own are already rounded to steps of 5, and the list is sorted by the rounded miles, so the order tells no more. A group's and an event's miles are exact: their spots are public.
2. **`you`** is null without a ZIP code on the map; the page then shows "Add your ZIP code" (`/me/edit`) where Near you stands. It never holds a district.
3. **`people`** is the whole list; the page shows 8 and "Show all N".
4. Sizes on the screen: everything is in the frame's units. `zoomOf(view)` is how much a view enlarges; the plain page divides every marker's size by it so that it stays as large on the screen (`px` in `map-view.tsx`).

## 5. Events

`LUMA_CALENDAR_ICS` is the feed's address (PFP's: `https://api.lu.ma/ics/get?entity=calendar&id=cal-XeW2m73s6p0QXko`); read at most every 15 minutes, kept on a failure, one line in the log. Without it, the fixture: the feed of 2026-11-29 with the `ORGANIZER` lines and "Hosted by …" taken out (the feed names its hosts; the repository must not). To make it anew: fetch the feed into an empty folder outside the repository, drop every `ORGANIZER` line and cut "Hosted by …" from the end of each `DESCRIPTION` (`/tmp/pfp-map/b1-scratch/make-fixture.py <cal.ics> lib/luma-fixture.ics` does both, while it is there); `lib/luma.test.ts` holds the fixture against both and names its events, so the tests change with it. Prototype-only: `LUMA_FIXTURE` names another fixture file (the future's, written to `tmp/` when its world is seeded).

## 6. The generated files

`npm run generate-map` (23 seconds, 45 MB of downloads into a temporary folder; `-- --dir <folder>` keeps them): Census cartographic states 2025 (1:20,000,000 for the outlines, 1:500,000 to clip to the shoreline), TIGER/Line 2026 districts of the 120th Congress, and the 2010 ZIP code populations that `generate-zip-towns` uses. mapshaper 0.6.121 runs through `npx`: no dependency was added. It writes `lib/map/`, 3.3 MB in git, the same on every run:

| File | Raw | Gzipped | Who gets it |
| --- | --- | --- | --- |
| `states.json`: 51 outlines to 0.1 unit, bounds, a label's spot | 32.5 KB | 12.3 KB | The browser, in the US's view. |
| `districts/<state>.json`: the districts to 0.01 unit (150 m; Alaska 450 m), and the state's outline of the same lines | 2,730 KB in 51 files; median 46 KB; TX 252, CA 217, AK 132, FL 104 | 684 KB; median 12 KB; TX 70, CA 59, AK 35, FL 28 | The browser, for the states in view. |
| `places.json`: 861 places | 101.4 KB | 25.6 KB | The server. |
| `zips.json`: 33,641 ZIP code areas' districts, 891 regions' places | 404.7 KB | 86.0 KB | The server. |

The pages as the plain page sends them (dev server, HTML with React's copy of it, so every path twice):

| Page | today | future |
| --- | --- | --- |
| `/map` | 222 KB, 51 KB gzipped | 803 KB, 129 KB gzipped |
| `/map/ny` | 427 KB, 112 KB | 669 KB, 147 KB |
| `/map/tx` | 957 KB, 261 KB | 1,449 KB, 332 KB |
| `/map/ny-12` | 203 KB, 53 KB | 211 KB, 54 KB |
| `/map/you` | 137 KB, 37 KB | 183 KB, 45 KB |

Texas is too heavy. What makes it so: the districts at 150 m, which only a district's view needs (a state's view could do with a coarser copy); the neighbours' outlines at the same detail (the coarse `STATES[code].d` would do, at the price of slivers of up to 2 units along the border); and a `<Link>` per dot, each of which React sends twice.

## 7. Decisions where the spec was silent, and deviations

1. **The projection is in the repository** (`lib/projection.ts`), not mapshaper's `-proj albersusa`: the generator and the server project with the same function, so an event's coordinates and the ring are exact, and no table of positions is needed. The ZIP table therefore holds district and place only; a ZIP code's position is `spotOfZip` (its internal point from `lib/zip-centroids.json`, projected).
2. **A place's name** is the town that holds most of its region's people, not the town of its most populous ZIP code area (design-fable 7.2): that rule named Ann Arbor's region after Taylor and Boston's after Malden. Its centre is the middle, by people, of that town's ZIP code areas within 40 miles of the largest. Regions of the same town and state within 40 miles are one place (New York is 10 regions). The 2 regions of one ZIP code area alone are counted with the nearest place of their state, so that no count is one ZIP code's.
3. **On the map** is a ZIP code of the 50 states and DC. Whoever has a ZIP code of a territory, or of no region the Census knows, is counted nowhere, so that the US's numbers are the sum of the states'.
4. **A district for a ZIP code without an area of its own** (a post office's boxes) is the one at its region's middle, as `lib/zip.ts` places it. 1 ZIP code area's internal point lies in no district (60611, in Lake Michigan) and has its region's too.
5. **Local groups**: hidden ones are on no map, an admin's neither, and one without a ZIP code has no place and is left out everywhere. A group's miles, and whether it is "within 50 miles", are from its place's centre, where it is drawn; Teams measures from its ZIP code, so the two can differ near 50 miles.
6. **Events**: an event's state and district are its nearest ZIP code area's. Its day and hour are by the clock of most of its state; online, Eastern. An event shows until it ends. A point's own group or event is its card and not in its lists.
7. **People**: an area's list has everyone in the hub who lives there, for the US also whoever has no ZIP code (last); a point's list only who has one.
8. **The dots' size**: `dotRadius(count, largest)`: area proportional to count, 3 units for one person, the map's largest dot at most 20, none under 1.5.
9. **A state's neighbours** and the states around a point are drawn from their fine outlines, and only the inset in view: Alaska and Hawaii lie below the Southwest in the frame, so a view of Texas would otherwise have Hawaii in it.
10. **The tab** was changed (trivial); **the wide frame** was not: the page uses `wide` (1,040 px).

## 8. Prototype-only

Each is marked `PROTOTYPE:` in the code (`grep -rn PROTOTYPE app components lib scripts`): the switch between dots and shading (`shade=1`, `SHADES`, `shadeOf`, `SHADE_OPACITY`); the two worlds (`scripts/map-worlds.ts`, its test, `--world` in `scripts/local.ts`); `LUMA_FIXTURE` in `lib/luma.ts`.

## 9. Unfinished, or known to be wrong

1. **"Within 50 miles" is rough outside cities**, by the spec's own rule (4.4: the places whose centre lies there). 5.4% of people (16% of ZIP code areas) live over 50 miles from their own place's centre, 16% over 30: their own signup is not "within 50 miles" of them, and they see what is around a town they do not live in. Alpine, Texas, counts in a place centred 180 miles away; all of Hawaii outside Honolulu counts at a dot on Oahu.
2. **Place names** come from `lib/zip-towns.json` and are a census place's: in New Jersey and Pennsylvania, where townships are no census places, some are a neighbourhood's ("Vista Center, NJ" for Jackson, "Rutgers University-Livingston Campus, NJ" for Piscataway). People shows the same names.
3. **Marks cover dots.** A group's place is a dot's centre, and New York's dot lies under the Union Square rally's mark in the US's view, where it cannot be clicked. The plain page draws a group's mark beside its dot, up and to the right, and an event's on its venue; places have no list in the panel to reach them by.
4. **A district's count is wrong for some people** (design-opus 7.4: 8 to 9 in 100), as the spec accepts; the page says no district of a person.
5. **State lines run through water**: the states' shapes include rivers and bays (the Hudson, the East River), so Manhattan's districts show no water between them and New Jersey; only the sea and the Great Lakes are clipped.
6. **Not built, yours**: the zoom's animation, hover, the phone layout, the wide frame, the faded neighbours' look (the plain page sets an opacity), dark mode's check, `scripts/color_balance.py`, and the page's place in `scripts/walkthrough.py` and the standard seed (rule 5 asks for both once the page is real).
7. **Not done on purpose**: `README.md`, `CLAUDE.md`, a line for `LUMA_CALENDAR_ICS` in the README (`.env.example` has one), `npm run smoke`. `next build` passes, with each state's districts a chunk of its own.

## 10. Proof

Screenshots of the plain page, which were looked at, in `/tmp/pfp-map/b1-shots/` (`*-map.png` is the map alone, enlarged): the US in both worlds (`today-us`, `future-us`), states (`today-state-ny`, `today-state-ca-map`, `future-state-mn`, `future-state-tx-map`, `future-state-ak-map`, `future-state-hi-map`), districts (`today-district-ny-12`, `future-district-mn-5`), points (`today-point-you`, `today-point-event`, `today-point-place-chicago`, `future-point-you`, `future-point-group`, `future-point-place-anchorage-map`), each viewer (`today-dc-*`, `today-admin-*`, `future-far-*`, `future-admin-*`), and the shading (`*-shading*`). Around Minneapolis the towns stand where they are (Maple Grove northwest, St. Paul east, Lakeville south, Hudson across the St. Croix); Alaska and Hawaii sit in their insets, and a ring in Alaska is 0.35 as wide. `geometry-check-*.png` is a second drawing of `lib/map/`, by a script of its own, with 19 cities placed by `lib/projection.ts`: every place as a dot on the states, districts in their states, and the ring around Manhattan with Princeton (42 miles) inside and Trenton (55) and Bridgeport (52) outside.
