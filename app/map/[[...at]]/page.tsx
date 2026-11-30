import { notFound, redirect } from 'next/navigation'
import { kindLine } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { MapKey } from '@/components/map-key'
import { flagDay, MapCrumbs, MapPanel } from '@/components/map-panel'
import { MapView, type MapArea, type MapScene } from '@/components/map-view'
import { getMap, type AreaRow, type MapData } from '@/data/map'
import { membersLabel } from '@/lib/format'
import { inView, mapPath, selectionAt, STATES } from '@/lib/map'
import { filterOf, filterQuery, shownOf } from '@/lib/people-filter'
import { insetOf, insetOfState } from '@/lib/projection'
import { requireInHub } from '@/lib/session'

/** What the map draws of a state or a district: how many are on the newsletter stays in the panel. */
const areaOf = ({ code, name, path, members, share }: AreaRow): MapArea => ({
  ...{ code, name, path, members, share },
})

/**
 * What the map draws of `getMap`'s answer: its numbers and marks, without the panel's lists.
 * `query` is what rides along on every link of the page.
 */
function sceneOf(map: MapData, shading: boolean, query: string): MapScene {
  const { selection, panel, view, you } = map
  const point = panel.kind === 'point' ? panel : null
  // Alaska and Hawaii lie as insets below the Southwest: a zoomed view is of one inset.
  const inset =
    selection.kind === 'us'
      ? null
      : point
        ? insetOf(point.spot.lat, point.spot.lon)
        : insetOfState(map.state!)
  return {
    kind: point ? 'point' : (selection.kind as 'us' | 'state' | 'district'),
    name: panel.name,
    view,
    focus: map.state,
    district: selection.kind === 'district' ? selection.district : null,
    inset,
    // The whole US and a large state's view take the states' coarse outlines; a small state's
    // view, a district's and a point's are zoomed so far that their neighbours need the fine
    // ones.
    fine:
      point || selection.kind === 'district' || (map.state && !STATES[map.state].wide)
        ? Object.keys(STATES).filter(
            (code) =>
              code !== map.state && insetOfState(code) === inset && inView(STATES[code].box, view),
          )
        : [],
    states: map.states.map(areaOf),
    districts: map.districts && map.districts.map(areaOf),
    dots: map.dots,
    largest: map.largest,
    groups: map.groups.map(({ slug, name, kind, size, state, x, y, path }) => ({
      id: slug,
      name,
      facts: `${kindLine(kind)} · ${membersLabel(size)}`,
      open: kind === 'local_community',
      ...{ state, x, y, path },
    })),
    events: map.events.map((event) => ({
      id: event.id,
      name: event.title,
      facts: `${event.day}, ${event.time} · ${event.venue?.split(', ')[0]}`,
      day: flagDay(event.day),
      state: event.state!,
      x: event.x!,
      y: event.y!,
      path: event.path!,
    })),
    you: you && { place: you.place, path: you.path },
    ring: point ? point.ring.d : null,
    selected: point && {
      kind: point.of,
      id:
        selection.kind === 'place' ? selection.id : (point.group?.slug ?? point.event?.id ?? 'you'),
    },
    shading,
    query,
  }
}

// The map (the vault's task "add a events and groups map", Spec), for whoever is in the hub, at
// /map and below: the path says what is selected (lib/map.ts, `selectionAt`): the US, a state
// (/map/ny), a district (/map/ny-12), the viewer's own ZIP code (/map/you), a town area
// (/map/places/asheville-nc), a local group (/map/groups/<slug>) or an in-person event
// (/map/events/<id>). The map zooms to it and the panel says what is there, both from one
// call of `getMap` (rule 54). Anything else is not found; /map/you without a ZIP code leads to
// /map, which asks for one, and a state, a district or "you" in capitals to its address in
// lower case, both with the query they came with.
//
// The page is the window's whole width: on a desktop the map fills what the panel leaves and
// stays in place while the page scrolls the panel past it; on a phone the map comes first and
// the panel below it. What is not the path's rides in the query: `shade=1`, the switch from
// the dots to the shading; `interests` and `hours`, the filters of the panel's people
// (lib/people-filter.ts), all three carried by every link of the page; and `people=58`, how
// many of the panel's people show, beyond the first 8 (Spec, People, 4), which no link carries
// on: another view or another filter shows the first 8 again.
export default async function MapPage({ params, searchParams }: PageProps<'/map/[[...at]]'>) {
  const person = await requireInHub()
  const [{ at }, query] = await Promise.all([params, searchParams])
  // Where the page leads on to another address, the query goes along.
  const asked = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      [value ?? []].flat().map((one): [string, string] => [name, one]),
    ),
  ).toString()
  const onTo = (path: string) => redirect(asked ? `${path}?${asked}` : path)
  const selection = selectionAt(at)
  if (!selection) {
    // A state, a district or "you" in capitals (/map/NY) leads to its one address.
    const lower = at?.length === 1 ? selectionAt([at[0].toLowerCase()]) : null
    if (lower) onTo(mapPath(lower))
    notFound()
  }
  const map = await getMap(person, selection)
  if (!map) {
    if (selection.kind === 'you') onTo(mapPath({ kind: 'us' }))
    notFound()
  }
  const shading = query.shade === '1'
  const filter = filterOf(query)
  const address = (path: string, ...pairs: [string, string][]) => {
    const carried = new URLSearchParams(pairs).toString()
    return carried ? `${path}?${carried}` : path
  }
  const shade: [string, string][] = shading ? [['shade', '1']] : []
  const to = (path: string) => address(path, ...shade, ...filterQuery(filter))
  const here = mapPath(selection)
  const scene = sceneOf(map, shading, to(''))

  return (
    <HubFrame person={person} tab="map" full>
      <div className="lg:flex">
        {/* 69px is the top bar with its ribbon. */}
        <div className="relative flex min-w-0 flex-col lg:sticky lg:top-[69px] lg:h-[calc(100dvh-69px)] lg:min-h-[420px] lg:flex-1">
          {/* The keyboard's way past the map's links, of which the whole US can have hundreds:
              the panel's lists lead to the same views. Seen only while it has the focus. */}
          <a
            href="#map-title"
            className="pointer-events-none absolute top-3 left-3 z-[2] panel px-3 py-2 text-sm font-bold opacity-0 focus:pointer-events-auto focus:opacity-100"
            data-testid="skip-map"
          >
            Skip the map
          </a>
          <MapCrumbs map={map} to={to} />
          <MapView scene={scene} />
          <MapKey
            shading={shading}
            dots={address(here, ...filterQuery(filter))}
            shades={address(here, ['shade', '1'], ...filterQuery(filter))}
            ring={map.panel.kind === 'point'}
          />
        </div>
        <MapPanel
          map={map}
          to={to}
          here={here}
          shading={shading}
          filter={filter}
          shown={shownOf(query)}
          showMore={(people) =>
            address(here, ...shade, ...filterQuery(filter), ['people', `${people}`])
          }
        />
      </div>
    </HubFrame>
  )
}
