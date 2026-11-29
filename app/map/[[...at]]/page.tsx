import { notFound, redirect } from 'next/navigation'
import { kindLine } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { MapKey } from '@/components/map-key'
import { flagDay, MapPanel } from '@/components/map-panel'
import { MapView, type MapScene } from '@/components/map-view'
import { getMap, type MapData } from '@/data/map'
import { membersLabel } from '@/lib/format'
import { inView, mapPath, selectionAt, STATES } from '@/lib/map'
import { insetOf, insetOfState } from '@/lib/projection'
import { requireInHub } from '@/lib/session'

/** What the map draws of `getMap`'s answer: its numbers and marks, without the panel's lists. */
function sceneOf(map: MapData, shading: boolean): MapScene {
  const { selection, panel, view } = map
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
    states: map.states,
    districts: map.districts,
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
    you: map.you && {
      d: map.you.ring.d,
      x: map.you.spot.x,
      y: map.you.spot.y,
      inset: insetOf(map.you.spot.lat, map.you.spot.lon),
    },
    ring: point && point.of !== 'you' ? point.ring.d : null,
    selected: !point
      ? null
      : selection.kind === 'place'
        ? selection.id
        : (point.group?.slug ?? point.event?.id ?? 'you'),
    shading,
  }
}

// The map (the vault's task "add a events and groups map", merged spec 2 and 3), for whoever is
// in the hub, at /map and below: the path says what is selected (lib/map.ts, `selectionAt`):
// the US, a state (/map/ny), a district (/map/ny-12), the viewer's own ZIP code (/map/you), a
// place (/map/places/asheville-nc), a local group (/map/groups/<slug>) or an in-person event
// (/map/events/<id>). The map zooms to it and the panel says what is there, both from one
// call of `getMap` (rule 53). Anything else is not found; /map/you without a ZIP code leads to
// /map, which asks for one.
//
// The page is the window's whole width: on a desktop the map fills what the panel leaves and
// stays in place while the page scrolls the panel past it; on a phone the map comes first and
// the panel below it. Two things of the address are not the path's: `people=all` shows every
// person of the panel's list, and, PROTOTYPE, `shade=1` fills the areas by their count in the
// dots' place (merged spec 7.1), a switch for Simon to compare with the dots.
export default async function MapPage({ params, searchParams }: PageProps<'/map/[[...at]]'>) {
  const person = await requireInHub()
  const [{ at }, query] = await Promise.all([params, searchParams])
  const selection = selectionAt(at)
  if (!selection) notFound()
  const map = await getMap(person, selection)
  if (!map) {
    if (selection.kind === 'you') redirect(mapPath({ kind: 'us' }))
    notFound()
  }
  // PROTOTYPE: the switch between dots and shading rides along on every link of the page.
  const shading = query.shade === '1'
  const to = (path: string) => (shading ? `${path}?shade=1` : path)
  const here = mapPath(selection)

  return (
    <HubFrame person={person} tab="map" full>
      <div className="lg:flex">
        {/* 69px is the top bar with its ribbon. */}
        <div className="flex min-w-0 flex-col lg:sticky lg:top-[69px] lg:h-[calc(100dvh-69px)] lg:min-h-[420px] lg:flex-1">
          <MapView scene={sceneOf(map, shading)} />
          <MapKey
            shading={shading}
            dots={here}
            shades={`${here}?shade=1`}
            ring={map.you !== null}
          />
        </div>
        <MapPanel
          map={map}
          to={to}
          all={query.people === 'all'}
          showAll={`${here}?people=all${shading ? '&shade=1' : ''}`}
        />
      </div>
    </HubFrame>
  )
}
