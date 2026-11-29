'use client'

import Link from 'next/link'
import {
  use,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react'
import type { AreaRow, Dot } from '@/data/map'
import { districtsOf, dotRadius, shadeOf, STATES, zoomOf, type ViewBox } from '@/lib/map-shapes'
import { FRAME, insetOfState, type Inset } from '@/lib/projection'

// The map (the vault's task "add a events and groups map", merged spec 2): one `<svg>` of the
// states, the districts of the state in view, a dot per place, the local groups, the events
// and the 50-mile ring, in the view of the selection. Everything in it that can be clicked is
// a link to that thing's own view, so the page works without this file's script: the server
// draws the same svg. With it, the browser draws the next view itself from the page's numbers
// and the shapes it has already (lib/map-shapes.ts), the zoom from one view to the next is
// animated, and a hover says what a shape is. No library, nothing from another site.
//
// Sizes: the shapes are in the frame's units and zoom with the view; every mark (a dot, a
// local group's square, an event's flag, a label) is drawn in pixels and stays as large on the
// screen whatever the zoom (`map-px` in app/globals.css).

/** A local group or an event on the map: where it is, what a hover says, and its own view. */
export type MapMark = {
  id: string
  name: string
  facts: string
  state: string
  x: number
  y: number
  path: string
}

/** What the map draws: `getMap`'s numbers and marks, without the panel's lists. */
export type MapScene = {
  kind: 'us' | 'state' | 'district' | 'point'
  name: string
  view: ViewBox
  /** The state whose districts are drawn (a state's view, a district's), and that district. */
  focus: string | null
  district: string | null
  /** The inset the view lies in; null for the whole US, which shows all three. */
  inset: Inset | null
  /** Around a point or a district: the states in view, drawn as finely as districts are. */
  fine: string[]
  states: AreaRow[]
  districts: AreaRow[] | null
  dots: Dot[]
  largest: number
  /** A forming local group is `open`: a hollow square. */
  groups: (MapMark & { open: boolean })[]
  /** `day` is the flag's: "Dec 5". */
  events: (MapMark & { day: string })[]
  /** The viewer's own ZIP code: the dashed ring around it. */
  you: { d: string; x: number; y: number; inset: Inset } | null
  /** The selected point's ring, where it is not the viewer's own. */
  ring: string | null
  /** The selected point: a place's id, a local group's or an event's. */
  selected: string | null
  /** PROTOTYPE: the areas filled by their count, in the dots' place (merged spec 7.1). */
  shading: boolean
}

const INSETS: Inset[] = ['lower48', 'alaska', 'hawaii']

const count = (value: number) => value.toLocaleString('en-US')

/** What a hover says of a state, a district or a place: its numbers. */
function numbers({ signedUp, inHub }: { signedUp: number; inHub: number }, groups = 0): string {
  const local =
    groups === 0 ? '' : ` · ${groups === 1 ? '1 local group' : `${groups} local groups`}`
  return `${count(signedUp)} signed up · ${count(inHub)} in the hub${local}`
}

// --- The zoom (merged spec 2.4) ---

/**
 * What the map showed last, in this browser: where the next view's zoom starts, and what it
 * fades in or out against. The page below /map is mounted anew for every selection, so this is
 * kept here, beside the component; it is forgotten once no map is on the page any more.
 */
const last = {
  view: null as ViewBox | null,
  focus: null as string | null,
  inset: null as Inset | null,
  mounted: 0,
}

/** The longest a zoom takes, in milliseconds (merged spec 2.4). */
const ZOOM_MS = 700

const RHO = Math.SQRT2

/**
 * The way from one view to another that looks smoothest (van Wijk and Nuij, "Smooth and
 * efficient zooming and panning", as d3-interpolate's `interpolateZoom` writes it out): straight
 * in where the one holds the other, and out and in again between two that lie far apart.
 * `at(t)` is the view at 0 to 1 of the way, `length` how far it is.
 */
function flight(from: ViewBox, to: ViewBox): { at: (t: number) => ViewBox; length: number } {
  const tall = FRAME.height / FRAME.width
  const [x0, y0, w0] = [from.x + from.width / 2, from.y + from.height / 2, from.width]
  const [x1, y1, w1] = [to.x + to.width / 2, to.y + to.height / 2, to.width]
  const [dx, dy] = [x1 - x0, y1 - y0]
  const d2 = dx * dx + dy * dy
  const view = (x: number, y: number, w: number): ViewBox => ({
    x: x - w / 2,
    y: y - (w * tall) / 2,
    width: w,
    height: w * tall,
  })
  if (d2 < 1e-6) {
    const s = Math.log(w1 / w0) / RHO
    return { length: Math.abs(s), at: (t) => view(x0, y0, w0 * Math.exp(RHO * t * s)) }
  }
  const d1 = Math.sqrt(d2)
  const b0 = (w1 * w1 - w0 * w0 + 4 * d2) / (4 * w0 * d1)
  const b1 = (w1 * w1 - w0 * w0 - 4 * d2) / (4 * w1 * d1)
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
  const s = (r1 - r0) / RHO
  return {
    length: Math.abs(s),
    at: (t) => {
      const turn = RHO * t * s + r0
      const u = (w0 / (2 * d1)) * (Math.cosh(r0) * Math.tanh(turn) - Math.sinh(r0))
      return view(x0 + u * dx, y0 + u * dy, (w0 * Math.cosh(r0)) / Math.cosh(turn))
    },
  }
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** How much larger than their count says the dots are in a view: the further in, the larger. */
const growth = (view: ViewBox) => Math.min(3, zoomOf(view) ** 0.3)

/** What the marks' sizes follow (`map-px`, `map-spot` in app/globals.css). */
const sizes = (view: ViewBox) => ({ '--u': view.width / FRAME.width, '--grow': growth(view) })

function show(svg: SVGSVGElement, view: ViewBox): void {
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`)
  for (const [name, value] of Object.entries(sizes(view))) svg.style.setProperty(name, `${value}`)
}

// --- Labels: which of them have room ---

type Rect = [x0: number, y0: number, x1: number, y1: number]

const meet = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

/** How wide a label of the map's small type is, about, in pixels. */
const widthOf = (text: string) => text.length * 6.5

const FLAG = { height: 18, tip: 6 }

/** An event's flag: a pill with its day, and a tip that ends at the venue, above it or below. */
function flagPath(width: number, up: boolean): string {
  const [half, side] = [width / 2, up ? -1 : 1]
  const [near, far] = [side * FLAG.tip, side * (FLAG.tip + FLAG.height)]
  const r = 5
  return (
    `M0 0L${-4} ${near}H${-half + r}Q${-half} ${near} ${-half} ${near + side * r}` +
    `V${far - side * r}Q${-half} ${far} ${-half + r} ${far}H${half - r}` +
    `Q${half} ${far} ${half} ${far - side * r}V${near + side * r}` +
    `Q${half} ${near} ${half - r} ${near}H4Z`
  )
}

// --- The frame: what a hover says, and marks ---

/**
 * The map's frame: it fills what the page gives it, and says of whatever the mouse is over
 * what it is and its numbers, in a small box beside the pointer, and outlines the state or
 * district (a touch has no hover: the panel says the same). The svg is its child and is not
 * drawn again when the box changes.
 */
function Frame({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const over = useRef<SVGAElement | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const [tip, setTip] = useState<{ name: string; facts: string } | null>(null)

  function place() {
    if (!frame.current || !box.current) return
    const { width, height } = frame.current.getBoundingClientRect()
    const { offsetWidth, offsetHeight } = box.current
    const { x, y } = pointer.current
    const left = x + 16 + offsetWidth > width ? x - 12 - offsetWidth : x + 16
    const top = y + 18 + offsetHeight > height ? y - 10 - offsetHeight : y + 18
    box.current.style.transform = `translate(${Math.max(4, left)}px, ${Math.max(4, top)}px)`
  }
  useLayoutEffect(place, [tip])

  const outline = (link: SVGAElement | null) =>
    link?.closest('[data-inset]')?.querySelector('.map-hover') ?? null

  function point(link: SVGAElement | null) {
    if (link === over.current) return
    outline(over.current)?.removeAttribute('d')
    over.current = link
    const shape = link?.hasAttribute('data-area') ? link.querySelector('path') : null
    if (shape) outline(link)?.setAttribute('d', shape.getAttribute('d') ?? '')
    setTip(link ? { name: link.dataset.tip ?? '', facts: link.dataset.facts ?? '' } : null)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || !frame.current) return
    const { left, top } = frame.current.getBoundingClientRect()
    pointer.current = { x: event.clientX - left, y: event.clientY - top }
    point((event.target as Element).closest<SVGAElement>('a[data-tip]'))
    place()
  }

  return (
    <div
      ref={frame}
      className="relative aspect-[975/610] w-full overflow-hidden lg:aspect-auto lg:min-h-0 lg:flex-1"
      onPointerMove={move}
      onPointerLeave={() => point(null)}
    >
      {children}
      <div
        ref={box}
        className={`pointer-events-none absolute top-0 left-0 z-[1] max-w-[280px] panel px-3 py-2 text-sm leading-snug shadow-lg ${tip ? '' : 'invisible'}`}
        role="status"
        data-testid="map-tip"
      >
        <p className="font-bold">{tip?.name}</p>
        <p className="text-muted">{tip?.facts}</p>
      </div>
    </div>
  )
}

// --- The svg ---

/** A mark's spot, for `map-px`. */
const at = (x: number, y: number) => ({ '--x': x, '--y': y }) as CSSProperties

/** A state's districts, and the state's own outline over them. */
function Districts({
  scene,
  href,
  k,
  className,
}: {
  scene: MapScene
  href: (path: string) => string
  /** How many pixels a unit of the frame is in this view. */
  k: number
  className?: string
}) {
  const shapes = use(districtsOf(scene.focus!))
  const rows = scene.districts ?? []
  // The selected one last: its frame lies over its neighbours'.
  const ordered = [...rows].sort(
    (a, b) => Number(a.code === scene.district) - Number(b.code === scene.district),
  )
  // PROTOTYPE: under the districts' shades, the state's own, as the whole US shows it.
  const state = scene.states.find(({ code }) => code === scene.focus)
  const under = scene.shading && state ? `map-shade-${shadeOf(state.signedUp)}` : ''
  return (
    <g data-testid="map-districts">
      {/* The state stays land while its districts' lines come. */}
      <path d={shapes.outline} className={`map-under ${under}`} />
      <g className={className}>
        {ordered.map((district) => {
          const selected = district.code === scene.district
          // PROTOTYPE: the shading of the districts (merged spec 7.1).
          const shade = scene.shading ? `map-shade-${shadeOf(district.signedUp)}` : ''
          return (
            <Link
              key={district.code}
              href={href(district.path)}
              prefetch={false}
              aria-label={`${district.name}: ${numbers(district, district.groups)}`}
              aria-current={selected ? 'page' : undefined}
              data-tip={district.name}
              data-facts={numbers(district, district.groups)}
              data-area=""
              data-testid={`district-${district.code}`}
            >
              <path
                d={shapes.districts[district.code].d}
                className={`map-district ${shade} ${selected ? 'is-selected' : ''}`}
              />
            </Link>
          )
        })}
      </g>
      <path d={shapes.outline} className="map-outline" />
      {rows.length > 1 &&
        rows.map(({ code }) => {
          const { box, at: spot } = shapes.districts[code]
          // Its number, where the district is large enough on the screen to hold it.
          if ((box[2] - box[0]) * k < 38 || (box[3] - box[1]) * k < 24) return null
          return (
            <text key={code} className="map-px map-code" style={at(spot[0], spot[1])} y={4}>
              {code.slice(3)}
            </text>
          )
        })}
    </g>
  )
}

/** A state around a point or a district, as finely drawn as its districts are. */
function FineState({ state, href, faded }: { state: AreaRow; href: string; faded: boolean }) {
  const { outline } = use(districtsOf(state.code))
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={`${state.name}: ${numbers(state, state.groups)}`}
      data-tip={state.name}
      data-facts={numbers(state, state.groups)}
      data-area=""
      data-testid={`state-${state.code}`}
    >
      <path d={outline} className={`map-land ${faded ? 'is-faded' : ''}`} />
    </Link>
  )
}

function Scene({ scene }: { scene: MapScene }) {
  const svg = useRef<SVGSVGElement>(null)
  const { view, focus, shading } = scene
  // What the map showed before this view: what fades in or out is said against it.
  const [before] = useState(() => ({ ...last }))
  // How many pixels a unit of the frame is while the whole US shows: what the marks' sizes
  // and the labels' room follow. The server takes a desktop's, and the stylesheet about what
  // the window's width gives (`--ppu` in globals.css), until the browser has measured.
  const [ppu, setPpu] = useState(1.05)

  useLayoutEffect(() => {
    const measure = () => {
      const { width, height } = svg.current!.getBoundingClientRect()
      if (width === 0) return
      const measured = Math.min(width / FRAME.width, height / FRAME.height)
      svg.current!.style.setProperty('--ppu', `${measured}`)
      setPpu(measured)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])

  // The zoom: from what the map showed last to this view, at most 0.7 seconds; none where
  // there was no map before, where the view is the same, and for whoever asked for less motion.
  useLayoutEffect(() => {
    const [element, from] = [svg.current!, last.view]
    Object.assign(last, { focus, inset: scene.inset, mounted: last.mounted + 1 })
    const leave = () => {
      last.mounted--
      // Forgotten once the map is gone: coming back to it later starts still.
      setTimeout(() => last.mounted === 0 && Object.assign(last, { view: null, focus: null }))
    }
    const same = from && Math.abs(from.x - view.x) + Math.abs(from.width - view.width) < 0.01
    if (!from || same || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      last.view = view
      show(element, view)
      return leave
    }
    const way = flight(from, view)
    const duration = Math.min(ZOOM_MS, Math.max(380, way.length * 300))
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / duration)
      last.view = t < 1 ? way.at(ease(t)) : view
      show(element, last.view)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    show(element, from)
    return () => {
      cancelAnimationFrame(frame)
      leave()
    }
  }, [view, focus, scene.inset])

  const href = (path: string) => (shading ? `${path}?shade=1` : path)
  const k = ppu * zoomOf(view)
  const moved = before.view !== null
  const faded = (code: string) => focus !== null && code !== focus
  const wasFaded = (code: string) => before.focus !== null && code !== before.focus
  // A dot's radius on the screen in this view (`--m` of `map-spot` in globals.css says the same
  // to the browser): smaller on a small map, larger the further the view is zoomed in.
  const grow = Math.min(1, Math.max(0.7, ppu)) * growth(view)
  const radius = (dot: Dot) => dotRadius(dot.signedUp, scene.largest) * grow
  const dotAt = new Map(scene.dots.map((dot) => [`${dot.x} ${dot.y}`, dot]))
  // PROTOTYPE: with the shading, the dots stand only in a point's view.
  const dotted = !shading || scene.kind === 'point'
  const seen = (x: number, y: number) =>
    x >= view.x && x <= view.x + view.width && y >= view.y && y <= view.y + view.height
  const screen = (x: number, y: number) => [(x - view.x) * k, (y - view.y) * k]

  // A local group's square stands on its place's dot, at its upper right; a place's second
  // group beside the first.
  const groupsAt = new Map<string, number>()
  const squares = scene.groups.map((group) => {
    const spot = `${group.x} ${group.y}`
    const nth = groupsAt.get(spot) ?? 0
    groupsAt.set(spot, nth + 1)
    const dot = dotted ? dotAt.get(spot) : undefined
    const off = dot ? radius(dot) * 0.707 : 0
    return { group, x: off + nth * 12, y: -off - 10 }
  })

  // What a flag or a name must not cover: the local groups' squares and the viewer's own spot.
  const taken: Rect[] = squares.map(({ group, x, y }) => {
    const [left, top] = screen(group.x, group.y)
    return [left + x - 2, top + y - 2, left + x + 12, top + y + 12]
  })
  if (scene.you) {
    const [x, y] = screen(scene.you.x, scene.you.y)
    taken.push([x - 6, y - 6, x + 6, y + 6])
  }
  const free = (rect: Rect) => !taken.some((other) => meet(other, rect))

  // The events' flags: above the venue; below it where that would cover something.
  const flags = scene.events.map((event) => {
    const [x, y] = screen(event.x, event.y)
    const width = widthOf(event.day) + 16
    const rect = (up: boolean): Rect =>
      up
        ? [x - width / 2, y - FLAG.tip - FLAG.height, x + width / 2, y - FLAG.tip]
        : [x - width / 2, y + FLAG.tip, x + width / 2, y + FLAG.tip + FLAG.height]
    const up = free(rect(true)) || !free(rect(false))
    taken.push(rect(up))
    return { event, width, up }
  })

  // The towns' names, in a zoomed view: the largest first, beside their dot, below or above
  // it, where no flag, no other dot and no other name stands.
  const named = scene.dots
    .filter((dot) => scene.kind !== 'us' && dotted && seen(dot.x, dot.y))
    .filter((dot) => scene.kind === 'point' || focus === dot.state)
    .sort((a, b) => b.signedUp - a.signedUp)
  const dotRects = named.map((dot): Rect => {
    const [[x, y], r] = [screen(dot.x, dot.y), radius(dot)]
    return [x - r, y - r, x + r, y + r]
  })
  const labels = named.flatMap((dot, index) => {
    if (index >= 60) return []
    const [[x, y], r] = [screen(dot.x, dot.y), radius(dot)]
    const width = widthOf(`${dot.name} ${count(dot.signedUp)}`)
    const sides: { rect: Rect; x: number; y: number; anchor: 'start' | 'middle' | 'end' }[] = [
      { rect: [x + r + 5, y - 8, x + r + 5 + width, y + 8], x: r + 5, y: 4, anchor: 'start' },
      { rect: [x - r - 5 - width, y - 8, x - r - 5, y + 8], x: -r - 5, y: 4, anchor: 'end' },
      {
        rect: [x - width / 2, y + r + 3, x + width / 2, y + r + 19],
        x: 0,
        y: r + 15,
        anchor: 'middle',
      },
      {
        rect: [x - width / 2, y - r - 19, x + width / 2, y - r - 3],
        x: 0,
        y: -r - 7,
        anchor: 'middle',
      },
    ]
    const side = sides.find(
      ({ rect }) =>
        rect[0] > 2 &&
        rect[2] < view.width * k - 2 &&
        free(rect) &&
        !dotRects.some((other, at) => at !== index && meet(other, rect)),
    )
    if (!side) return []
    taken.push(side.rect)
    return [{ dot, ...side }]
  })

  return (
    <svg
      ref={svg}
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      className={`map-svg absolute inset-0 block size-full ${shading ? 'is-shaded' : ''}`}
      style={sizes(view) as CSSProperties}
      role="group"
      aria-label={`Map: ${scene.name}`}
      data-testid="map"
    >
      {INSETS.map((inset) => {
        // Alaska and Hawaii lie as insets below the Southwest: a zoomed view shows its own
        // inset alone, and the others fade out as the zoom leaves the whole US.
        const shown = scene.inset === null || scene.inset === inset
        const was = moved && (before.inset === null || before.inset === inset)
        if (!shown && !was) return null
        const within = <T extends { state: string }>(list: T[]) =>
          list.filter(({ state }) => insetOfState(state) === inset)
        const states = scene.states.filter(({ code }) => insetOfState(code) === inset)
        return (
          <g
            key={inset}
            className={shown ? (moved && !was ? 'map-fade-in' : undefined) : 'map-gone'}
            data-inset={inset}
          >
            <g data-testid={inset === 'lower48' ? 'map-states' : undefined}>
              {states.map((state) => {
                if (state.code === focus) return null
                if (scene.fine.includes(state.code)) {
                  return (
                    <FineState
                      key={state.code}
                      state={state}
                      href={href(state.path)}
                      faded={faded(state.code)}
                    />
                  )
                }
                const fade =
                  moved && faded(state.code) !== wasFaded(state.code)
                    ? faded(state.code)
                      ? 'map-dim'
                      : 'map-undim'
                    : ''
                // PROTOTYPE: the shading of the states (merged spec 7.1), in the whole US's
                // view: around a state its neighbours are plain land, beside its districts'.
                const shade =
                  shading && scene.kind === 'us' ? `map-shade-${shadeOf(state.signedUp)}` : ''
                return (
                  <Link
                    key={state.code}
                    href={href(state.path)}
                    prefetch={false}
                    aria-label={`${state.name}: ${numbers(state, state.groups)}`}
                    data-tip={state.name}
                    data-facts={numbers(state, state.groups)}
                    data-area=""
                    data-testid={`state-${state.code}`}
                  >
                    <path
                      d={STATES[state.code].d}
                      className={`map-land ${shade} ${faded(state.code) ? 'is-faded' : ''} ${fade}`}
                    />
                  </Link>
                )
              })}
            </g>
            {focus && insetOfState(focus) === inset && (
              <Districts
                scene={scene}
                href={href}
                k={k}
                className={moved && before.focus !== focus ? 'map-fade-in' : undefined}
              />
            )}
            <g aria-hidden="true">
              {states.map(({ code }) => {
                const { box, at: spot } = STATES[code]
                // A state's two letters, where it is large enough on the screen to hold them.
                if (code === focus || scene.kind === 'point') return null
                // None on a phone's whole US, where only a few would fit.
                if (scene.kind === 'us' && ppu < 0.7) return null
                if ((box[2] - box[0]) * k < 34 || (box[3] - box[1]) * k < 22) return null
                return (
                  <text key={code} className="map-px map-code" style={at(spot[0], spot[1])} y={4}>
                    {code}
                  </text>
                )
              })}
            </g>
            <path className="map-hover" />

            {scene.you?.inset === inset && (
              <>
                <path d={scene.you.d} className="map-ring-under" />
                <path
                  d={scene.you.d}
                  className={`map-ring is-yours ${scene.selected === 'you' ? 'is-selected' : ''}`}
                  data-testid="your-ring"
                />
              </>
            )}
            {scene.ring && shown && scene.inset === inset && (
              <>
                <path d={scene.ring} className="map-ring-under" />
                <path d={scene.ring} className="map-ring is-selected" data-testid="ring" />
              </>
            )}

            {dotted && (
              <g data-testid={inset === 'lower48' ? 'map-dots' : undefined}>
                {within(scene.dots)
                  // The large ones first, so that a small one beside them can be hit.
                  .sort((a, b) => b.signedUp - a.signedUp)
                  .map((dot) => {
                    const r = dotRadius(dot.signedUp, scene.largest)
                    return (
                      <Link
                        key={dot.id}
                        href={href(dot.path)}
                        prefetch={false}
                        className={`map-px map-spot ${faded(dot.state) ? 'is-far' : ''}`}
                        style={at(dot.x, dot.y)}
                        aria-label={`${dot.name}, ${dot.state}: ${numbers(dot)}`}
                        aria-current={scene.selected === dot.id ? 'page' : undefined}
                        data-tip={`${dot.name}, ${dot.state}`}
                        data-facts={numbers(dot)}
                        data-testid={`dot-${dot.id}`}
                      >
                        {r * grow < 7 && <circle r={7 / grow} className="map-hit" />}
                        <circle r={r} className="map-dot" />
                        {scene.selected === dot.id && (
                          <circle r={r + 3.5 / grow} className="map-chosen" />
                        )}
                      </Link>
                    )
                  })}
              </g>
            )}
            <g aria-hidden="true" data-testid={inset === 'lower48' ? 'map-towns' : undefined}>
              {labels
                .filter(({ dot }) => insetOfState(dot.state) === inset)
                .map(({ dot, x, y, anchor }) => (
                  <text
                    key={dot.id}
                    className="map-px map-label"
                    style={at(dot.x, dot.y)}
                    x={x}
                    y={y}
                    textAnchor={anchor}
                  >
                    {dot.name} <tspan className="map-label-count">{count(dot.signedUp)}</tspan>
                  </text>
                ))}
            </g>

            <g data-testid={inset === 'lower48' ? 'map-groups' : undefined}>
              {squares
                .filter(({ group }) => insetOfState(group.state) === inset)
                .map(({ group, x, y }) => (
                  <Link
                    key={group.id}
                    href={href(group.path)}
                    prefetch={false}
                    className="map-px map-mark"
                    style={at(group.x, group.y)}
                    aria-label={`${group.name}: ${group.facts}`}
                    aria-current={scene.selected === group.id ? 'page' : undefined}
                    data-tip={group.name}
                    data-facts={group.facts}
                    data-testid={`group-${group.id}`}
                  >
                    <rect x={x - 4} y={y - 4} width={18} height={18} className="map-hit" />
                    <rect
                      x={x}
                      y={y}
                      width={10}
                      height={10}
                      rx={2.5}
                      className={`map-group ${group.open ? 'is-open' : ''}`}
                    />
                    {scene.selected === group.id && (
                      <rect
                        x={x - 3.5}
                        y={y - 3.5}
                        width={17}
                        height={17}
                        rx={5}
                        className="map-chosen"
                      />
                    )}
                  </Link>
                ))}
            </g>
            <g data-testid={inset === 'lower48' ? 'map-events' : undefined}>
              {flags
                .filter(({ event }) => insetOfState(event.state) === inset)
                .map(({ event, width, up }) => (
                  <Link
                    key={event.id}
                    href={href(event.path)}
                    prefetch={false}
                    className={`map-px map-mark map-flag ${scene.selected === event.id ? 'is-selected' : ''}`}
                    style={at(event.x, event.y)}
                    aria-label={`${event.name}: ${event.facts}`}
                    aria-current={scene.selected === event.id ? 'page' : undefined}
                    data-tip={event.name}
                    data-facts={event.facts}
                    data-testid={`event-${event.id}`}
                  >
                    <path d={flagPath(width, up)} />
                    <text y={up ? -FLAG.tip - 5 : FLAG.tip + 13} textAnchor="middle">
                      {event.day}
                    </text>
                  </Link>
                ))}
            </g>
            {scene.you?.inset === inset && (
              <circle r={4} className="map-px map-you" style={at(scene.you.x, scene.you.y)} />
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function MapView({ scene }: { scene: MapScene }) {
  return (
    <Frame>
      <Scene scene={scene} />
    </Frame>
  )
}
