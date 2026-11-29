import Link from 'next/link'
import type { MapData } from '@/data/map'
import { districtsOf, dotRadius, inView, shadeOf, STATES, zoomOf } from '@/lib/map'
import { insetOf, insetOfState } from '@/lib/projection'

// The map (the vault's task "add a events and groups map", merged spec 2): one `<svg>` that the
// server draws from the shapes of lib/map.ts and the numbers of `getMap`, in the view of the
// selection. Everything in it that can be clicked is a link to that thing's own view. No
// script, no library, nothing from another site.
//
// This is the plain map of the prototype's foundation: the real geometry in the right view,
// with a `<title>` on each shape as its hover. How it looks and moves is not settled here.

/** PROTOTYPE: how strongly a shade's step is filled: from none to 100 and more (`SHADES`). */
const SHADE_OPACITY = [0, 0.12, 0.26, 0.42, 0.62, 0.85]

const numbers = ({ signedUp, inHub }: { signedUp: number; inHub: number }) =>
  `${signedUp} signed up · ${inHub} in the hub`

/**
 * `link` makes a view's path the address to link (the page's switch between dots and shading
 * rides along). `shading`: PROTOTYPE, the areas filled by their count in the dots' place
 * (merged spec 7.1).
 */
export async function MapView({
  map,
  shading,
  link,
}: {
  map: MapData
  shading: boolean
  link: (path: string) => string
}) {
  const { view, selection, panel } = map
  const zoom = zoomOf(view)
  // A length that stays as large on the screen whatever the view.
  const px = (length: number) => Math.round((length / zoom) * 1000) / 1000
  // Alaska and Hawaii lie as insets below the Southwest: a view of one inset draws nothing of
  // the others, which would stand in its middle.
  const inset =
    selection.kind === 'us'
      ? null
      : panel.kind === 'point'
        ? insetOf(panel.spot.lat, panel.spot.lon)
        : insetOfState(map.state!)
  const drawn = (state: string | null) =>
    inset === null || (state !== null && insetOfState(state) === inset)
  const yours = map.you && (inset === null || insetOf(map.you.spot.lat, map.you.spot.lon) === inset)
  // A dot or a mark is drawn if it is of the view's inset and in the view or within one view's
  // width or height of it: a zoomed view does not carry the whole country's.
  const around = {
    x: view.x - view.width,
    y: view.y - view.height,
    width: 3 * view.width,
    height: 3 * view.height,
  }
  const marked = ({ state, x, y }: { state: string | null; x: number | null; y: number | null }) =>
    drawn(state) && x !== null && y !== null && inView([x, y, x, y], around)
  const point = panel.kind === 'point'
  const selected = selection.kind === 'district' ? selection.district : null
  const shapes = map.state ? await districtsOf(map.state) : null
  // The whole US draws every state's outline for it; a zoomed view the states that reach into
  // it, at the districts' detail, but the one whose districts are drawn.
  const fine =
    selection.kind === 'us'
      ? []
      : await Promise.all(
          map.states
            .filter(({ code }) => code !== map.state && drawn(code))
            .filter(({ code }) => inView(STATES[code].box, view))
            .map(async (state) => ({ state, outline: (await districtsOf(state.code)).outline })),
        )
  const shade = (count: number) => ({
    fill: 'var(--color-blue)',
    fillOpacity: SHADE_OPACITY[shadeOf(count)],
    stroke: 'none',
  })

  return (
    <svg
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      className="block h-auto w-full rounded-box border border-line bg-paper-2"
      role="img"
      aria-label={`Map: ${panel.name}`}
      data-testid="map"
    >
      {selection.kind === 'us' && (
        <g
          className="fill-paper stroke-line-strong"
          strokeWidth={0.75}
          strokeLinejoin="round"
          data-testid="map-states"
        >
          {map.states.map((state) => (
            <Link key={state.code} href={link(state.path)} data-testid={`state-${state.code}`}>
              <path d={STATES[state.code].d} vectorEffect="non-scaling-stroke" />
              {/* PROTOTYPE: the shading of the states, over their paper (merged spec 7.1). */}
              {shading && <path d={STATES[state.code].d} style={shade(state.signedUp)} />}
              <title>{`${state.name}: ${numbers(state)}`}</title>
            </Link>
          ))}
        </g>
      )}

      {fine.length > 0 && (
        // Around a state or a district its neighbours are faded; around a point nothing is.
        <g
          className="fill-paper stroke-line-strong"
          strokeWidth={0.75}
          strokeLinejoin="round"
          opacity={point ? undefined : 0.55}
          data-testid="map-neighbours"
        >
          {fine.map(({ state, outline }) => (
            <Link key={state.code} href={link(state.path)} data-testid={`near-${state.code}`}>
              <path d={outline} vectorEffect="non-scaling-stroke" />
              <title>{`${state.name}: ${numbers(state)}`}</title>
            </Link>
          ))}
        </g>
      )}

      {shapes && map.districts && (
        <g
          className="fill-paper stroke-ink"
          strokeWidth={0.75}
          strokeLinejoin="round"
          data-testid="map-districts"
        >
          {map.districts.map((district) => (
            <Link
              key={district.code}
              href={link(district.path)}
              data-testid={`district-${district.code}`}
            >
              <path
                d={shapes.districts[district.code].d}
                className={district.code === selected ? 'fill-blue-tint' : undefined}
                strokeWidth={district.code === selected ? 2 : undefined}
                vectorEffect="non-scaling-stroke"
              />
              {/* PROTOTYPE: the shading of the districts, over their paper. */}
              {shading && (
                <path d={shapes.districts[district.code].d} style={shade(district.signedUp)} />
              )}
              <title>{`${district.name}: ${numbers(district)}`}</title>
            </Link>
          ))}
          <path
            d={shapes.outline}
            className="pointer-events-none fill-none"
            strokeWidth={1.75}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}

      {map.you && yours && (
        <path
          d={map.you.ring.d}
          className="pointer-events-none fill-none stroke-ink"
          strokeWidth={1.5}
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
          data-testid="your-ring"
        />
      )}
      {point && panel.of !== 'you' && (
        <path
          d={panel.ring.d}
          className="pointer-events-none fill-none stroke-ink"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
          data-testid="ring"
        />
      )}

      {/* PROTOTYPE: with the shading, the dots stand only in a point's view. */}
      {(!shading || point) && (
        <g className="fill-ink stroke-paper" strokeWidth={0.75} data-testid="map-dots">
          {map.dots
            .filter(marked)
            // The large ones first, so that a small one beside them can be hit.
            .sort((a, b) => b.signedUp - a.signedUp)
            .map((dot) => (
              <Link key={dot.id} href={link(dot.path)} data-testid={`dot-${dot.id}`}>
                <circle
                  cx={dot.x}
                  cy={dot.y}
                  r={px(dotRadius(dot.signedUp, map.largest))}
                  fillOpacity={0.8}
                  vectorEffect="non-scaling-stroke"
                />
                <title>{`${dot.name}, ${dot.state}: ${numbers(dot)}`}</title>
              </Link>
            ))}
        </g>
      )}
      {point && (
        <g className="pointer-events-none fill-ink" fontSize={px(11)} data-testid="map-towns">
          {map.dots
            .filter((dot) => drawn(dot.state) && inView([dot.x, dot.y, dot.x, dot.y], view))
            .map((dot) => (
              <text
                key={dot.id}
                x={dot.x}
                y={dot.y - px(dotRadius(dot.signedUp, map.largest) + 4)}
                textAnchor="middle"
              >
                {dot.name} {dot.signedUp}
              </text>
            ))}
        </g>
      )}

      <g className="fill-red stroke-paper" strokeWidth={1.5} data-testid="map-groups">
        {map.groups.filter(marked).map((group) => (
          // A square, beside its place's dot rather than on it, so that both can be hit.
          <Link key={group.slug} href={link(group.path)} data-testid={`group-${group.slug}`}>
            <rect
              x={group.x + px(3)}
              y={group.y - px(13)}
              width={px(10)}
              height={px(10)}
              rx={px(2)}
              vectorEffect="non-scaling-stroke"
            />
            <title>{`${group.name}: ${group.size === 1 ? '1 member' : `${group.size} members`}`}</title>
          </Link>
        ))}
      </g>

      <g className="fill-blue stroke-paper" strokeWidth={1.5} data-testid="map-events">
        {map.events.filter(marked).map((event) => (
          // A diamond at its venue, with its day.
          <Link key={event.id} href={link(event.path!)} data-testid={`event-${event.id}`}>
            <rect
              x={event.x! - px(5)}
              y={event.y! - px(5)}
              width={px(10)}
              height={px(10)}
              rx={px(1.5)}
              transform={`rotate(45 ${event.x} ${event.y})`}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={event.x! + px(10)}
              y={event.y! + px(4)}
              fontSize={px(11)}
              className="stroke-none font-bold"
            >
              {event.day}
            </text>
            <title>{`${event.title}: ${event.day}, ${event.time}`}</title>
          </Link>
        ))}
      </g>
    </svg>
  )
}
