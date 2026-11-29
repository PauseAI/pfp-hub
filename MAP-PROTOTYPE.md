# The map page: the prototype

Branch `map-prototype`, worktree `pfp-hub-map`. Nothing here is merged or deployed; `README.md` and `CLAUDE.md` are not updated (that comes after Simon's feedback), so this file is the only description. It is for whoever takes the page on from Simon's feedback, and has read the merged spec, which is in the shared vault beside the two designs it was merged from and the screenshots: `other-files/hub map prototype 2026-11-29/hub map prototype, merged spec.md` (where a section below names `/tmp/pfp-map/merged-spec.md`, it is that file). What Simon reads is the vault's task `add a events and groups map`.

Two agents built it. The first laid the foundation: the boundary data and its generator, the geometry, the counts and their access rule, the events, two invented worlds, and a plain page. The second made the page: the layout, the map as it is drawn and moves, the panel, the phone, dark mode, the weight. Sections 2 and 8.11 to 8.27 are the second's; what the first wrote stands where it still holds.

A third agent began a review and was stopped after half an hour, so the page is reviewed in part only, and its findings were never written down. What it fixed is in its four commits (`2196096` to `1741fd1`): a ZIP code area whose internal point lies across a state line is counted in a district of its own state; an event's flag and the box of its day say month and day alone, also in another year; the keyboard stops only at what a view shows; a town's name may stand at a corner of its dot. After it, `d7c942c`: the feedback button is its mark alone on this page, since the panel reaches the corner it floats in (it still lies over whatever of the panel is in that corner, as on a phone). Its script `xb.py`, run after that, goes the same way through the page in Chromium, Firefox and WebKit: hover, the zoom, a district, Back twice, a dot. Not reviewed: the code, the numbers beyond the first fix, the privacy rules, the page without JavaScript, a slow connection.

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
4. Today's events are the fixture's, and real: the last one is on 2026-12-09. From 2026-12-10 the world "today" has no event unless the fixture is made anew (6).
5. **If the page reloads over and over** in `npm run local` (the console says "HMR hash mismatch"): stop it, `rm -rf .next/dev`, start it again. Turbopack's cache of an older state of the source does that, after the source changed while no server ran (a pull, a checkout, an edit). The worktree was left without `.next`.

## 2. The page as it is now

1. **Layout.** `HubFrame` has `full`: no column, the page lays out the window's whole width. From 1,024 px on the map fills what the 392 px panel leaves and stays in place (sticky, below the top bar) while the page scrolls the panel past it; the legend with the switch stands at the map's foot. Below 1,024 px one column: the map (in the frame's proportions, 390 by 244 on a phone), the legend, the panel. Nothing pans or pinches; a touch on the map scrolls the page.
2. **The map is a client component** (`components/map-view.tsx`). The server draws the same svg for the first load, so the page works without scripts (every shape, dot and mark is a link); after that the browser draws each next view itself from `getMap`'s numbers and the shapes it has (`lib/map-shapes.ts`: the states in the page's script, a state's districts as a chunk of their own, fetched once). The page below `/map` is mounted anew for every selection (Next keys it by the path), so what must outlive that is kept beside the component, in `camera`.
3. **The zoom** (`fly`, `flight`): from the view the map shows to the next, along van Wijk and Nuij's path (straight in where one view holds the other, out and in again between two far apart), eased, 380 to 700 ms by its length; at once under `prefers-reduced-motion`, and no CSS animation runs then either. A click on the map begins it at once, towards about where the link's view will be (`zoomAhead`), and the page that then comes bends it to the exact view without a stop. While it goes: the districts of the state in view fade in, those of the state left fade out, the neighbours dim, the other insets go. Back and Forward zoom too. Leaving the map forgets the camera.
4. **Marks keep their size on the screen.** Shapes are in the frame's units and zoom; every mark (a dot, a local group's square, an event's flag, a label, the viewer's spot) is drawn in pixels and scaled back by the view (`map-px` in `app/globals.css`: `--u`, which the zoom sets every frame, over `--ppu`, how many pixels a unit is, which the map measures; until it has, the stylesheet takes about what the window's width gives). Dots are smaller on a small map and grow, up to three times, the further the view is zoomed in (`--grow`).
5. **What is drawn.** Land is paper on the page's paper-2; the state in view has an ink outline and its districts as hairlines with their numbers, the selected district a pale blue fill; neighbours are faded and stay links. A dot per place in ink, its area by its count; a local group a red square at its dot's upper right, hollow while it is forming; an event a blue flag with its day ("Dec 5") whose tip ends at the venue, above it, or below where it would cover a square, the viewer's spot or another flag, and on a longer tip where the venue lies in a dot, so that no mark takes any of a dot; the viewer's 50 miles a dashed ring with their spot as a small ring; a selected point's 50 miles a ring with a faint fill, and its own mark framed. Town names with their counts stand beside the largest dots of a zoomed view where they have room (24 in a state, 60 around a point); a state's two letters and a district's number only where the shape is large enough on the screen and nothing else stands there.
6. **Hover** (a mouse): the state or district under it is outlined and washed blue, a dot turns blue, a mark gets an ink edge, and a box beside the pointer says the name and the numbers (a state's with its local groups, a group's status and members, an event's day, hour and venue). The keyboard's focus shows the same box. A touch has none: the panel says it.
7. **The panel** (`components/map-panel.tsx`): crumbs, the name, the numbers as three figures; then what a member can do, then who is there, then the breakdown. For the US: Near you (the town, the numbers within 50 miles, the nearest local group with a red Join, or "No local group within 50 miles." with "Create your local group"; without a ZIP code "Add your ZIP code"), Events, Local groups, People, States. For a state: Events, Local groups, People, Towns, Districts. For a point: its own facts and action in the head (a group's Join and "Group page", an event's "RSVP on Luma"), Local groups (for the viewer's own point without one, the callout with "Create your local group"), Events (or the nearest, marked), People, Towns. A list shows its first rows (3 events or groups, 6 areas, 8 people) and folds the rest ("37 more"; people: "Show all N", the address with `people=all`). The areas' two numbers have heads, "Signed up" and "In the hub"; areas with nobody are names alone in the fold ("Nobody yet: …"). A list without rows is one quiet line.
8. **The switch** (prototype-only) is the two-sided button right of the legend: Dots, Shading. Shading fills the states (the whole US) or the districts (a state's view) in six steps of ink, which the legend then shows with their ranges; dots stand only in a point's view then.
9. **A phone.** Dots at 0.7 of their size; the whole US has no state letters, and where it has more than six marks its flags are drawn small, without their day, and the squares smaller. What is too small to tap is in the panel: States, Districts, Towns, Events, Local groups.
10. **Checked.** Every screenful of both worlds as each viewer, at 1440 by 900 and 390 by 844, light and dark, by `scripts/color_balance.py`: 360 screenfuls, none over 3 times (taken as a person scrolling sees them: the map stays in place on a desktop). One view each in Playwright's Firefox and WebKit. The production build (`npm run build`, `next start`) under the page's Content-Security-Policy: no console error, the zoom and the chunks work. A tour of clicks through states, districts, points, the crumbs, Back and the switch: no console error.

## 3. The paths below `/map`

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

## 4. What is where

| File | What |
| --- | --- |
| `lib/projection.ts` | Albers USA: d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written out (it matches d3-geo to 1e-13). `project(lat, lon)`, `insetOf`, `insetOfState`, `ringAround`. Pure, no data: the browser has it. |
| `lib/map-shapes.ts` | Pure, the browser has it: `STATES` (the outlines for the whole US, and `wide`: whether a state has districts for its own whole view), `districtsOf(state, wide?)` (a state's district file, read on demand, the same promise every time), `US_VIEW`, `viewOf`, `zoomOf`, `inView`, `dotRadius`, `SHADES`, `shadeOf`. |
| `lib/map.ts` | Server only (it loads the ZIP table); hands on all of `lib/map-shapes.ts`. `DISTRICTS`, `PLACES`, `placeById`, `placeOfZip`, `districtOfZip`, `spotOfZip`, `spotAt` (an event's coordinates), `nearestZip`, `placesWithin`, `selectionAt`, `mapPath`, `ringOf`, `roundedMiles`, `timeZoneOf`. |
| `lib/luma.ts`, `lib/luma-fixture.ics` | The calendar's feed: `parseCalendar`, `upcoming`, `listEvents`. |
| `data/map.ts` | `getMap(person, selection, now?)`: everything the page shows (5). Rule 53 is stated in `data/rules.ts`. |
| `scripts/generate-map.ts`, `lib/map/` | `npm run generate-map` and its output (7). |
| `scripts/map-worlds.ts`, `scripts/local.ts` | The two worlds, and `--world`. |
| `app/map/[[...at]]/page.tsx` | The page: `sceneOf` picks what the map draws out of `getMap`'s answer (no list of the panel reaches the browser as data), and the layout. |
| `components/map-view.tsx` | The map, a client component: `Frame` (the hover's box and outline), `Scene` (the svg, the labels' layout), `camera`, `fly`, `flight`, `zoomAhead`. |
| `components/map-panel.tsx`, `components/map-key.tsx` | The panel; the legend with the switch. Server components. |
| `app/globals.css` | The map's styles, at its end: the colors by role, `map-px`, what fades. |
| `components/hub-frame.tsx` | The tab Map stands where People stood; a page with `tab="people"` (People, a profile) stands under it; `full`. `app/people/page.tsx` is untouched. |
| `lib/zip.ts` | New: `pointOfZip`, `milesApart`. `lib/format.ts`: `eventStartLabels`. `lib/env.ts`: `LUMA_CALENDAR_ICS`. |

Every part has a `data-testid`. Tests: `lib/projection.test.ts`, `lib/map.test.ts` (the wide districts too), `lib/luma.test.ts`, `data/map.test.ts` (rule 53 and what else the function returns), `scripts/map-worlds.test.ts`, and `getMap`'s line in the table of `data/hub.test.ts` (rule 22). The map's component has none: it was checked by looking and by clicking (2.10). `npm run check` is green: 59 files, 1,081 tests.

## 5. `getMap`'s return type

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
  towns: Dot[] | null            // a state's places with somebody, by count; null for the US and a district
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
  towns: Dot[]                   // the places within 50 miles with somebody, by count: what `near` sums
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
4. Sizes on the screen: the shapes, the rings and every position are in the frame's units; a mark is drawn in pixels (2.4).

## 6. Events

`LUMA_CALENDAR_ICS` is the feed's address (PFP's: `https://api.lu.ma/ics/get?entity=calendar&id=cal-XeW2m73s6p0QXko`); read at most every 15 minutes, kept on a failure, one line in the log. Without it, the fixture: the feed of 2026-11-29 with the `ORGANIZER` lines and "Hosted by …" taken out (the feed names its hosts; the repository must not). To make it anew: fetch the feed into an empty folder outside the repository, drop every `ORGANIZER` line and cut "Hosted by …" from the end of each `DESCRIPTION` (`/tmp/pfp-map/b1-scratch/make-fixture.py <cal.ics> lib/luma-fixture.ics` does both, while it is there); `lib/luma.test.ts` holds the fixture against both and names its events, so the tests change with it. Prototype-only: `LUMA_FIXTURE` names another fixture file (the future's, written to `tmp/` when its world is seeded).

## 7. The generated files, and what the pages weigh

`npm run generate-map` (7 seconds with the downloads kept, `-- --dir <folder>`; 45 MB of them otherwise): Census cartographic states 2025 (1:20,000,000 for the outlines, 1:500,000 to clip to the shoreline), TIGER/Line 2026 districts of the 120th Congress, and the 2010 ZIP code populations that `generate-zip-towns` uses. mapshaper 0.6.121 runs through `npx`: no dependency was added. It writes `lib/map/`, 4.5 MB in git, the same on every run:

| File | Raw | Gzipped | Who gets it |
| --- | --- | --- | --- |
| `states.json`: 51 outlines to 0.1 unit, bounds, a label's spot, `wide` | 33.0 KB | 12.4 KB | The browser, with the page's script. |
| `districts/<state>.json`: the districts to 0.01 unit (150 m; Alaska 450 m), and the state's outline of the same lines | 2,730 KB in 51 files; TX 252, CA 217, AK 132, FL 104 | 680 KB; TX 70, CA 59, AK 35, FL 28 | The browser, once per state: for a district's view, a small state's, and the states around a point. |
| `districts-wide/<state>.json`: the same simplified to 400 m (Alaska 1,200 m), for the 42 states whose own view is zoomed in less than 8 times | 1,083 KB in 42 files; TX 103, CA 97, FL 45, AK 44 | 300 KB; TX 33, CA 30, FL 12, AK 15 | The browser, once per state: for the whole state's view. |
| `places.json`: 861 places | 101.4 KB | 25.6 KB | The server. |
| `zips.json`: 33,641 ZIP code areas' districts, 891 regions' places | 404.7 KB | 86.0 KB | The server. |

The pages' HTML as the dev server sends it, before and now:

| Page | today, plain page | today, now | future, plain page | future, now |
| --- | --- | --- | --- | --- |
| `/map` | 222 KB, 51 KB gzipped | 207 KB, 39 KB | 803 KB, 129 KB | 678 KB, 96 KB |
| `/map/ny` | 427 KB, 112 KB | 195 KB, 41 KB | 669 KB, 147 KB | 590 KB, 91 KB |
| `/map/tx` | 957 KB, 261 KB | 272 KB, 70 KB | 1,449 KB, 332 KB | 705 KB, 123 KB |
| `/map/ny-12` | 203 KB, 53 KB | 210 KB, 51 KB | 211 KB, 54 KB | 521 KB, 94 KB |
| `/map/you` | 137 KB, 37 KB | 166 KB, 41 KB | 183 KB, 45 KB | 495 KB, 87 KB |

1. The production build sends a little less: today `/map` 184 KB, 33 KB gzipped; `/map/tx` 258 KB, 67 KB.
2. **A click** fetches the page's answer and, once per state, its shapes: to Texas today 45 KB (10 KB gzipped) and the wide districts' 33 KB; in the future's world 202 KB (35 KB gzipped) and the same 33 KB. Before, every visit of Texas was 261 to 332 KB.
3. What was taken of the cheap wins: a state's view takes districts simplified for it (a third of the bytes, half gzipped); its neighbours are the coarse outlines; no path is sent twice (the shapes come once in the HTML of a first load and otherwise from the script's chunks, which the browser keeps); a dot is one link, sent once as markup and once as a number row.
4. **What remains.** Texas's first load is 70 KB of HTML and 33 KB of shapes, of which the HTML's copy of the districts is half: a first load could draw the districts only once the chunk is there. A zoomed view is heavier than the plain page's, in the future's world by much (`/map/ny-12`, `/map/you`: 87 to 94 KB gzipped against 45 to 54; today 41 against 37): every view now carries every dot and mark of the country (in the future's world 600 dots and 40 groups), so that the zoom has them on its way; the cure is to send only what is near the view and let the browser keep the rest from the view before. A district's file holds every border twice (once per neighbour); a topology would halve it.

## 8. Decisions where the spec was silent, and deviations

1. **The projection is in the repository** (`lib/projection.ts`), not mapshaper's `-proj albersusa`: the generator and the server project with the same function, so an event's coordinates and the ring are exact, and no table of positions is needed. The ZIP table therefore holds district and place only; a ZIP code's position is `spotOfZip` (its internal point from `lib/zip-centroids.json`, projected).
2. **A place's name** is the town that holds most of its region's people, not the town of its most populous ZIP code area (design-fable 7.2): that rule named Ann Arbor's region after Taylor and Boston's after Malden. Its centre is the middle, by people, of that town's ZIP code areas within 40 miles of the largest. Regions of the same town and state within 40 miles are one place (New York is 10 regions). The 2 regions of one ZIP code area alone are counted with the nearest place of their state, so that no count is one ZIP code's.
3. **On the map** is a ZIP code of the 50 states and DC. Whoever has a ZIP code of a territory, or of no region the Census knows, is counted nowhere, so that the US's numbers are the sum of the states'.
4. **A district for a ZIP code without an area of its own** (a post office's boxes) is the one at its region's middle, as `lib/zip.ts` places it. 1 ZIP code area's internal point lies in no district (60611, in Lake Michigan) and has its region's too.
5. **Local groups**: hidden ones are on no map, an admin's neither, and one without a ZIP code has no place and is left out everywhere. A group's miles, and whether it is "within 50 miles", are from its place's centre, where it is drawn; Teams measures from its ZIP code, so the two can differ near 50 miles.
6. **Events**: an event's state and district are its nearest ZIP code area's. Its day and hour are by the clock of most of its state; online, Eastern. An event shows until it ends. A point's own group or event is its card and not in its lists.
7. **People**: an area's list has everyone in the hub who lives there, for the US also whoever has no ZIP code (last); a point's list only who has one.
8. **The dots' size**: `dotRadius(count, largest)`: area proportional to count; in pixels on a desktop's whole US 3.5 for one person, the map's largest dot at most 18, none under 1.75 (first 3, 20 and 1.5 units; changed with its test, for today's single signups and the future's cities). The map scales all of a view's dots alike (2.4).
9. **Only the inset in view** is drawn in a zoomed view: Alaska and Hawaii lie below the Southwest in the frame, so a view of Texas would otherwise have Hawaii in it. The states around a point, a district or a small state are drawn from their fine outlines; a large state's neighbours from the coarse ones (8.19).
10. **The tab** was changed (trivial).

The page's, where the merged spec was silent or says otherwise:

11. **Deviation: the browser draws the map after the first load** (merged spec 2.1: "inline SVG drawn by the server"). The server still draws it for every first load and for a browser without scripts. Reason: the zoom has to start from the view before, on an svg that stays; and the shapes then travel once, not with every page.
12. **Deviation: People stand before the areas below** (merged spec 3 lists States or Districts fifth and People sixth). Reason: the page's first job is who and what is near; the breakdown is for whoever explores. With 6 rows and a fold it no longer pushes anything far.
13. **Deviation: an event's flag says "Dec 5"**, its day without the weekday (merged spec 2.2: "labelled with their day"); the hover and the panel say "Sat, Dec 5". On a phone's whole US with more than six marks a flag has no day at all.
14. **Added: Towns**, a state's places by count and the places within 50 miles of a point (`towns` of `getMap`): a phone's way to the dots, and what "N signed up within 50 miles" is the sum of. Not of a district: a place is no part of one, and its count would exceed the district's.
15. **Folds**: events and local groups show 3, areas 6, then "N more" (a `<details>`, so without a script). People stay as the spec has them: 8, then "Show all N".
16. **Areas with nobody** are not rows: their names stand in the fold, as links ("Nobody yet: Alabama, Alaska, …"), so that a phone still reaches every state and district.
17. **Empty lists** are one line without a title: "No events or local groups here yet.", "No events here yet.", "No local group here yet.", "Nobody else in the hub here yet.", "No other local group within 50 miles.", "No events yet." The spec's own lines are as it has them.
18. **The colors.** A place's dot is ink; a local group red, an event blue, as the spec has them. Near you and the callout of the viewer's own point pair a blue title with their red action, as a callout of the hub does, and are ink where there is no action (a member of the nearest group). Join in a list is the small ink button (`button.tool`: an action in a row of a list); red only as the page's main action (Near you, a group's own view, "RSVP on Luma" in an event's own view). People's rows have the pin of People's facts, in blue, beside the red standing.
19. **A large state's neighbours are the coarse outlines** (to 0.1 unit, from the 1:20,000,000 file), which do not meet the state's own fine outline exactly: slivers of the page's background along the border, up to about 2 units, a few pixels in such a view and hard to see on faded land. A small state's view (no `wide` file: zoomed in 8 times or more), a district's and a point's take the fine outlines of the states in view, which meet exactly.
20. **The shading is ink**, not blue: a map shaded blue reads as an election map and tips the page's balance. In a state's view only its districts are shaded; its neighbours are plain land.
21. **The viewer's ring** is drawn in every view it lies in, also beside another point's ring.
22. **In lists a venue is its first words** ("Union Square Park"); the event's own view has the whole address.
23. **The hover's box** says of a state or district also how many local groups it has (merged spec 2.5: "name and numbers").
24. **The zoom begins before the page answers** (2.3). If the page then fails, the map stays where it flew while the panel shows the old selection, until the next click.
25. **The foot** (`HubFrame`'s privacy link) spans the window below the map and the panel; with a short panel the page still scrolls by the foot's height.
26. **Hawaii** is hit anywhere in its bounds in the whole US's view, the water between its islands too.
27. **A local group's own view** links its page as "Group page", a label the hub did not have.

## 9. Prototype-only

Each is marked `PROTOTYPE:` in the code (`grep -rn PROTOTYPE app components lib scripts`): the switch between dots and shading (`shade=1` in the page, the switch and the steps' legend in `components/map-key.tsx`, `shading` and `map-shade-…` in `components/map-view.tsx`, the six fills and `is-shaded` in `app/globals.css`, `SHADES` and `shadeOf` in `lib/map-shapes.ts`); the two worlds (`scripts/map-worlds.ts`, its test, `--world` in `scripts/local.ts`); `LUMA_FIXTURE` in `lib/luma.ts`.

## 10. Unfinished, or known to be wrong

1. **"Within 50 miles" is rough outside cities**, by the spec's own rule (4.4: the places whose centre lies there). 5.4% of people (16% of ZIP code areas) live over 50 miles from their own place's centre, 16% over 30: their own signup is not "within 50 miles" of them, and they see what is around a town they do not live in. Alpine, Texas, counts in a place centred 180 miles away; all of Hawaii outside Honolulu counts at a dot on Oahu.
2. **Place names** come from `lib/zip-towns.json` and are a census place's: in New Jersey and Pennsylvania, where townships are no census places, some are a neighbourhood's ("Vista Center, NJ" for Jackson, "Rutgers University-Livingston Campus, NJ" for Piscataway). People shows the same names. The map now prints them beside the dots.
3. **Dots cover dots.** No mark takes any of a dot any more, but a town's dot beside a city's lies on it: in today's whole US 61 in 100 of New York's dot open New York, the rest Newark and Elmont. A state's or a point's view, and the panel's Towns, part them.
4. **A district's count is wrong for some people** (design-opus 7.4: 8 to 9 in 100), as the spec accepts; the page says no district of a person.
5. **State lines run through water**: the states' shapes include rivers and bays (the Hudson, the East River), so Manhattan's districts show no water between them and New Jersey; only the sea and the Great Lakes are clipped. A city's district at its own view is angular: its lines are simplified to 150 m.
6. **Before the browser has run the script** (a slow phone, no JavaScript) the marks' sizes are the stylesheet's guess from the window's width (within about 15 in 100), and names and flags are laid out for a desktop: on a phone some then overlap until the script measures.
7. **A phone's whole US in the future's world is crowded**: 600 dots, 40 squares and 8 flags on 390 by 244 pixels. It shows where people are; what is there is in the panel.
8. **A tall state is small**: every view has the frame's proportions (975 by 610), whatever the window's, so Idaho, Illinois or New Jersey leave room at their sides that a view fitted to the window would use.
9. **Labels are measured by a rule of thumb** (6.5 pixels a letter), not by the browser: a long name can touch its neighbour.
10. **While a click's page is on its way** nothing but the zoom says so; a state whose shapes are not yet in the browser waits for them too (33 KB for Texas).
11. **Firefox and Safari**: one view each was looked at in Playwright's builds, and is drawn as in Chrome; the zoom and the hover were tried in Chrome alone.
12. **The dev server can reload in a loop** after the source changed while it was down (1.5).
13. **Not done**: the page's place in `scripts/walkthrough.py` (`PAGES`, `checks`) and people for it in the standard seed (rule 5 asks for both once the page is real; the standard seed does show the map, with 25 signed up), a test of the map's component, `README.md`, `CLAUDE.md`, a line for `LUMA_CALENDAR_ICS` in the README (`.env.example` has one), `npm run smoke`.
14. **Weight**: 7.4.

## 11. Proof

1. **Screenshots for Simon**, of the page as it is: the vault's `other-files/hub map prototype 2026-11-29/`, twelve files whose names begin with "hub map prototype, ": the US today and in the future's world, Texas with its districts and the mouse on one, a district, the viewer's own point with "Create your local group", a local group's, an event's, the shading of the US and of Texas, a phone's US and point, dark mode on a desktop and on a phone.
2. **The plain page's**, in `/tmp/pfp-map/b1-shots/` while it is there (`*-map.png` is the map alone, enlarged). `geometry-check-*.png` is a second drawing of `lib/map/`, by a script of its own, with 19 cities placed by `lib/projection.ts`: every place as a dot on the states, districts in their states, and the ring around Manhattan with Princeton (42 miles) inside and Trenton (55) and Bridgeport (52) outside. Around Minneapolis the towns stand where they are (Maple Grove northwest, St. Paul east, Lakeville south, Hudson across the St. Croix); Alaska and Hawaii sit in their insets, and a ring in Alaska is 0.35 as wide.
3. **What was run**: 2.10.
