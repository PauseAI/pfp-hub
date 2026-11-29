import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { MapPanel } from '@/components/map-panel'
import { MapView } from '@/components/map-view'
import { getMap } from '@/data/map'
import { mapPath, selectionAt } from '@/lib/map'
import { requireInHub } from '@/lib/session'

// The map (the vault's task "add a events and groups map", merged spec 2 and 3), for whoever is
// in the hub, at /map and below: the path says what is selected (lib/map.ts, `selectionAt`):
// the US, a state (/map/ny), a district (/map/ny-12), the viewer's own ZIP code (/map/you), a
// place (/map/places/asheville-nc), a local group (/map/groups/<slug>) or an in-person event
// (/map/events/<id>). The map zooms to it and the panel says what is there, both from one
// call of `getMap` (rule 53). Anything else is not found; /map/you without a ZIP code leads to
// /map, which asks for one.
//
// This is the prototype's foundation: the map and the panel are plain, to prove the geography,
// the numbers and the links. Two things of the address are not the path's: `people=all` shows
// every person of the panel's list, and, PROTOTYPE, `shade=1` fills the areas by their count
// in the dots' place (merged spec 7.1), a switch for Simon to compare with the dots.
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
  const link = (path: string) => (shading ? `${path}?shade=1` : path)
  const here = mapPath(selection)
  const toggle = shading ? here : `${here}?shade=1`

  return (
    <HubFrame person={person} tab="map" wide>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 lg:sticky lg:top-24">
          <MapView map={map} shading={shading} link={link} />
          {/* PROTOTYPE: the switch between the dots and the shading (merged spec 7.1). */}
          <p className="mt-2 flex gap-4 text-sm" data-testid="map-switch">
            <Link
              href={toggle}
              scroll={false}
              className="underline"
              aria-pressed={shading}
              data-testid="shade-toggle"
            >
              {shading ? 'Dots' : 'Shading'}
            </Link>
          </p>
        </div>
        <div className="w-full flex-none lg:w-[380px]">
          <MapPanel
            map={map}
            link={link}
            all={query.people === 'all'}
            showAll={`${here}?people=all${shading ? '&shade=1' : ''}`}
          />
        </div>
      </div>
    </HubFrame>
  )
}
