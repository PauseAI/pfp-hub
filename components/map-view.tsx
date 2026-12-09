'use client'

import Link from 'next/link'
import {
  use,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import type { AreaRow, Dot } from '@/data/map'
import {
  districtsOf,
  dotRadius,
  inView,
  shadeFill,
  shadeOf,
  shareLabel,
  STATES,
  viewOf,
  zoomOf,
  type Box,
  type ViewBox,
} from '@/lib/map-shapes'
import { NEARBY_MILES } from '@/lib/links'
import { FRAME, insetOfState, type Inset } from '@/lib/projection'

// The map (the vault's task "add a events and groups map", Spec, The map): one `<svg>` of the
// states, the districts of the state in view, the members as a dot per town area or as the
// areas' shading, the local groups, the events, the viewer's own dot ("You") and a point's
// ring of `NEARBY_MILES`, in the view of the selection. Everything in it that can be clicked is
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

/** A state or a district as the map draws it: its members, and per million residents. */
export type MapArea = Pick<AreaRow, 'code' | 'name' | 'path' | 'members' | 'share'>

/** What the map draws: `getMap`'s numbers and marks, without the panel's lists. */
export type MapScene = {
  kind: 'us' | 'state' | 'district' | 'point'
  name: string
  view: ViewBox
  /**
   * The state whose districts are drawn (a state's view, a district's, and around a point the
   * state it lies in), and the selected district.
   */
  focus: string | null
  district: string | null
  /** The inset the view lies in; null for the whole US, which shows all three. */
  inset: Inset | null
  /** Around a point, a district or a small state: the states in view, drawn as finely as districts. */
  fine: string[]
  states: MapArea[]
  districts: MapArea[] | null
  dots: Dot[]
  largest: number
  /** A local circle is `open`: a hollow square. */
  groups: (MapMark & { open: boolean })[]
  /** `day` is the flag's: "Dec 5". */
  events: (MapMark & { day: string })[]
  /**
   * The viewer's own dot (Spec, The map, 3): the town area's (`place`) that they are counted
   * in, which is drawn differently, says "You" and opens their own view (`path`). Nothing
   * stands at their ZIP code.
   */
  you: { place: string; path: string } | null
  /** The selected point's ring of `NEARBY_MILES`: the only ring there is. */
  ring: string | null
  /** The selected point, by its kind: a place's id, a local group's or an event's, or "you". */
  selected: { kind: 'place' | 'group' | 'event' | 'you'; id: string } | null
  /**
   * The switch (Spec, The map, 4): the areas filled by their members per million residents, in
   * the dots' place, on the scale that lib/map-shapes.ts fixes (`SCALE`).
   */
  shading: boolean
  /** What rides along on every link: the switch and the people's filters, "?shade=1", or "". */
  query: string
}

const INSETS: Inset[] = ['lower48', 'alaska', 'hawaii']

const count = (value: number) => value.toLocaleString('en-US')

/** What a hover says of a town area: its members. */
const members = (value: number) => (value === 1 ? '1 member' : `${count(value)} members`)

/** What a hover says of a state or a district: its members; with the shading, per million too. */
const numbers = (area: MapArea, shading: boolean) =>
  shading && area.members > 0
    ? `${members(area.members)} · ${shareLabel(area.share)} per million`
    : members(area.members)

/** With the shading, an area's fill: where its share lies on the scale; none without a member. */
function fillOf(area: MapArea | undefined, scene: MapScene): CSSProperties | undefined {
  const step = scene.shading && area ? shadeOf(area.share) : null
  return step === null ? undefined : { fill: shadeFill(step) }
}

// --- The zoom (Spec, The map, 2) ---

/** The longest a zoom takes, in milliseconds. */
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

/**
 * A size as the svg is given it, to a hundredth: what comes of a power or a root differs in its
 * last digit between the server's engine and Firefox's or Safari's, which the page that the
 * server drew must not.
 */
const px = (value: number) => Math.round(value * 100) / 100

/** How much larger than their count says the dots are in a view: the further in, the larger. */
const growth = (view: ViewBox) => px(Math.min(3, zoomOf(view) ** 0.3))

/** What the marks' sizes follow (`map-px`, `map-spot` in app/globals.css). */
const sizes = (view: ViewBox) => ({ '--u': view.width / FRAME.width, '--grow': growth(view) })

function show(svg: SVGSVGElement, view: ViewBox): void {
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`)
  for (const [name, value] of Object.entries(sizes(view))) svg.style.setProperty(name, `${value}`)
}

/** A zoom under way: its way, when it began and how long it takes, and where it ends. */
type Zoom = {
  way: ReturnType<typeof flight>
  start: number
  duration: number
  to: ViewBox
  /** How far `to` is from the way's own end, and from which part of the way on it bends there. */
  bend: { x: number; y: number; width: number; from: number } | null
}

/**
 * The map's camera, in this browser: what it shows now, on which svg, and the zoom under way.
 * The page below /map is mounted anew for every selection, so this is kept here, beside the
 * component: the next view's zoom starts where this one is, and goes on over the change of the
 * page; what fades in or out is said against what was shown (`focus`, `dim`, `inset`). It is
 * forgotten once no map is on the page any more.
 */
const camera = {
  view: null as ViewBox | null,
  svg: null as SVGSVGElement | null,
  zoom: null as Zoom | null,
  frame: 0,
  focus: null as string | null,
  /** The state whose neighbours were faded: an area's view's; none around a point. */
  dim: null as string | null,
  /** Whether that state's districts were the whole state's view's (`districtsOf`). */
  wide: false,
  inset: null as Inset | null,
  mounted: 0,
}

/** Whether a zoom towards the one view can end at the other without starting anew. */
function alike(a: ViewBox, b: ViewBox): boolean {
  const apart = Math.hypot(
    a.x + a.width / 2 - b.x - b.width / 2,
    a.y + a.height / 2 - b.y - b.height / 2,
  )
  return apart < 0.2 * b.width && Math.abs(Math.log(a.width / b.width)) < 0.2
}

function step(now: number): void {
  const { zoom } = camera
  if (!zoom) return
  const t = Math.min(1, (now - zoom.start) / zoom.duration)
  let view = zoom.way.at(ease(t))
  if (zoom.bend) {
    const part = ease(Math.max(0, (t - zoom.bend.from) / (1 - zoom.bend.from || 1)))
    const width = view.width + part * zoom.bend.width
    view = {
      x: view.x + part * zoom.bend.x,
      y: view.y + part * zoom.bend.y,
      width,
      height: (width * FRAME.height) / FRAME.width,
    }
  }
  camera.view = t < 1 ? view : zoom.to
  if (camera.svg) show(camera.svg, camera.view)
  if (t < 1) camera.frame = requestAnimationFrame(step)
  else camera.zoom = null
}

/**
 * Zooms the map from what it shows to a view, in at most 0.7 seconds (Spec, The map, 2); at
 * once where it showed nothing before, and for whoever asked for less motion. A zoom that is
 * under way to about that view (the one a click began, before the page answered) goes on, and
 * bends to end at it.
 */
function fly(to: ViewBox): void {
  const { view: from, zoom } = camera
  if (zoom && alike(zoom.to, to)) {
    const end = zoom.way.at(1)
    const from = Math.min(1, (performance.now() - zoom.start) / zoom.duration)
    zoom.bend = { x: to.x - end.x, y: to.y - end.y, width: to.width - end.width, from }
    zoom.to = to
    return
  }
  cancelAnimationFrame(camera.frame)
  camera.zoom = null
  const still = !from || (from.x === to.x && from.y === to.y && from.width === to.width)
  if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    camera.view = to
    if (camera.svg) show(camera.svg, to)
    return
  }
  const way = flight(from, to)
  const duration = Math.min(ZOOM_MS, Math.max(380, way.length * 300))
  camera.zoom = { way, start: performance.now(), duration, to, bend: null }
  camera.frame = requestAnimationFrame(step)
}

/** About how far a mile is on the map, in the frame's units; Alaska's inset is smaller. */
const MILE = { lower48: 0.328, hawaii: 0.328, alaska: 0.116 }

/**
 * A click on the map begins the zoom at once, towards about where the link's own view will
 * be: its state's or district's bounds, or the `NEARBY_MILES` around its mark. The page that then
 * comes says exactly where (`fly`).
 */
function zoomAhead(event: MouseEvent<SVGSVGElement>): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest<SVGAElement>('a')
  if (!link || !camera.view) return
  if (link.dataset.box) {
    fly(viewOf(link.dataset.box.split(' ').map(Number) as Box))
  } else if (link.classList.contains('map-px')) {
    const [x, y] = ['--x', '--y'].map((name) => Number(link.style.getPropertyValue(name)))
    const inset = link.closest<SVGGElement>('[data-inset]')?.dataset.inset as Inset
    const r = MILE[inset] * NEARBY_MILES
    fly(viewOf([x - r, y - r, x + r, y + r], 0.1))
  }
}

// --- Labels: which of them have room ---

type Rect = [x0: number, y0: number, x1: number, y1: number]

const meet = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

/** How wide a label of the map's small type is, about, in pixels. */
const widthOf = (text: string) => text.length * 6.5

const FLAG = { height: 18, tip: 6 }

/**
 * A flag: a pill for an event's day, or for "You", and a tip of some length that ends at the
 * venue or at the edge of the viewer's own dot, above it or below. `small` is an event's flag
 * without its day, for the whole US on a phone.
 */
function flagPath(width: number, up: boolean, tip: number, small = false): string {
  const [half, side] = [width / 2, up ? -1 : 1]
  const [height, r, foot] = small ? [11, 3.5, 2.5] : [FLAG.height, 5, 4]
  const [near, far] = [side * tip, side * (tip + height)]
  return (
    `M0 0L${-foot} ${near}H${-half + r}Q${-half} ${near} ${-half} ${near + side * r}` +
    `V${far - side * r}Q${-half} ${far} ${-half + r} ${far}H${half - r}` +
    `Q${half} ${far} ${half} ${far - side * r}V${near + side * r}` +
    `Q${half} ${near} ${half - r} ${near}H${foot}Z`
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
    const shape = link?.dataset.box ? link.querySelector('path') : null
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

  // The keyboard's way: the box stands at the middle of what has the focus.
  function focus(event: FocusEvent<HTMLDivElement>) {
    const link = (event.target as Element).closest<SVGAElement>('a[data-tip]')
    if (!link?.matches(':focus-visible') || !frame.current) return
    const [here, within] = [link.getBoundingClientRect(), frame.current.getBoundingClientRect()]
    pointer.current = {
      x: here.left + here.width / 2 - within.left,
      y: here.top + here.height / 2 - within.top,
    }
    point(link)
    place()
  }

  return (
    <div
      ref={frame}
      className="relative aspect-[975/610] w-full overflow-hidden lg:aspect-auto lg:min-h-0 lg:flex-1"
      onPointerMove={move}
      onPointerLeave={() => point(null)}
      onClick={() => setTip(null)}
      onFocus={focus}
      onBlur={() => point(null)}
    >
      {children}
      {/* Unheard: each link of the map says the same in its `aria-label`. */}
      <div
        ref={box}
        className={`pointer-events-none absolute top-0 left-0 z-[1] max-w-[280px] panel px-3 py-2 text-sm leading-snug shadow-lg ${tip ? '' : 'invisible'}`}
        aria-hidden="true"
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

/**
 * A link of the map that lies outside the view is no stop of the keyboard's: its focus would
 * be nowhere to see, and would scroll the page. The panel's lists lead there.
 */
const tabStop = (shown: boolean) => (shown ? undefined : -1)

/** A state's districts, and the state's own outline over them. */
function Districts({
  scene,
  href,
  k,
  roomAt,
  className,
}: {
  scene: MapScene
  href: (path: string) => string
  /** How many pixels a unit of the frame is in this view. */
  k: number
  /** Whether a district's number has room at a spot. */
  roomAt: (spot: readonly [number, number]) => boolean
  className?: string
}) {
  const shapes = use(districtsOf(scene.focus!, scene.kind === 'state'))
  // Those whose shapes came: none where the browser could not fetch them.
  const rows = (scene.districts ?? []).filter(({ code }) => shapes.districts[code])
  // The selected one last: its frame lies over its neighbours'.
  const ordered = [...rows].sort(
    (a, b) => Number(a.code === scene.district) - Number(b.code === scene.district),
  )
  // Under the districts' shades, the state's own, as the whole US shows it.
  const state = scene.states.find(({ code }) => code === scene.focus)
  return (
    <g data-testid="map-districts">
      {/* The state stays land while its districts' lines come. */}
      <path d={shapes.outline} className="map-under" style={fillOf(state, scene)} />
      <g className={className}>
        {ordered.map((district) => {
          const selected = district.code === scene.district
          return (
            <Link
              key={district.code}
              href={href(district.path)}
              prefetch={false}
              tabIndex={tabStop(inView(shapes.districts[district.code].box, scene.view))}
              aria-label={`${district.name}: ${numbers(district, scene.shading)}`}
              aria-current={selected ? 'page' : undefined}
              data-tip={district.name}
              data-facts={numbers(district, scene.shading)}
              data-box={shapes.districts[district.code].box.join(' ')}
              data-testid={`district-${district.code}`}
            >
              <path
                d={shapes.districts[district.code].d}
                className={`map-district ${selected ? 'is-selected' : ''}`}
                style={fillOf(district, scene)}
              />
            </Link>
          )
        })}
      </g>
      {/* The state's own outline, in an area's view: around a point the ring is what is framed. */}
      {scene.kind !== 'point' && <path d={shapes.outline} className="map-outline" />}
      {rows.length > 1 &&
        rows.map(({ code }) => {
          const { box, at: spot } = shapes.districts[code]
          // Its number, where the district is large enough on the screen to hold it.
          if ((box[2] - box[0]) * k < 38 || (box[3] - box[1]) * k < 24 || !roomAt(spot)) return null
          return (
            <text key={code} className="map-px map-code" style={at(spot[0], spot[1])} y={4}>
              {code.slice(3)}
            </text>
          )
        })}
    </g>
  )
}

/** A shape's bounds, unseen, as something to hit. */
function HitBox({ box: [x0, y0, x1, y1] }: { box: Box }) {
  return <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} className="map-hit" />
}

/** The districts of the state the map has just left: they fade as the zoom goes. */
function Left({ state, wide }: { state: string; wide: boolean }) {
  const shapes = use(districtsOf(state, wide))
  return (
    <g className="map-gone" aria-hidden="true">
      {Object.entries(shapes.districts).map(([code, { d }]) => (
        <path key={code} d={d} className="map-district" />
      ))}
      <path d={shapes.outline} className="map-outline" />
    </g>
  )
}

/** A state around a point or a district, as finely drawn as its districts are. */
function FineState({
  state,
  href,
  faded,
  scene,
}: {
  state: MapArea
  href: string
  faded: boolean
  scene: MapScene
}) {
  const { outline } = use(districtsOf(state.code))
  return (
    <Link
      href={href}
      prefetch={false}
      tabIndex={tabStop(inView(STATES[state.code].box, scene.view))}
      aria-label={`${state.name}: ${numbers(state, scene.shading)}`}
      data-tip={state.name}
      data-facts={numbers(state, scene.shading)}
      data-box={STATES[state.code].box.join(' ')}
      data-testid={`state-${state.code}`}
    >
      <path
        d={outline}
        className={`map-land ${faded ? 'is-faded' : ''}`}
        style={fillOf(state, scene)}
      />
    </Link>
  )
}

function Scene({ scene }: { scene: MapScene }) {
  const svg = useRef<SVGSVGElement>(null)
  const { view, focus, shading } = scene
  // Around the state or the district in view its neighbours are faded; around a point none is.
  const dim = scene.kind === 'state' || scene.kind === 'district' ? focus : null
  // What the map showed before this view: what fades in or out is said against it.
  const [before] = useState(() => ({ ...camera }))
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

  // The zoom: this svg starts where the map was, and goes to its own view from there.
  useLayoutEffect(() => {
    const element = svg.current!
    const wide = scene.kind === 'state'
    Object.assign(camera, { svg: element, focus, dim, wide, inset: scene.inset })
    camera.mounted++
    if (camera.view) show(element, camera.view)
    fly(view)
    return () => {
      camera.mounted--
      // Forgotten once the map is gone: coming back to it later starts still.
      setTimeout(() => {
        if (camera.mounted > 0) return
        cancelAnimationFrame(camera.frame)
        Object.assign(camera, { view: null, svg: null, zoom: null, focus: null, inset: null })
        camera.dim = null
      })
    }
  }, [view, focus, dim, scene.kind, scene.inset])

  const href = (path: string) => `${path}${scene.query}`
  const k = ppu * zoomOf(view)
  const moved = before.view !== null
  const faded = (code: string) => dim !== null && code !== dim
  const wasFaded = (code: string) => before.dim !== null && code !== before.dim
  const chosen = (kind: 'place' | 'group' | 'event' | 'you', id: string) =>
    scene.selected?.kind === kind && scene.selected.id === id
  // The members as dots, or, with the shading, as the areas' fills: then the dots that stand
  // are the selected town area's own, which marks the middle of its ring, and the viewer's
  // own, "You" (Spec, The map, 3), which then is a mark at its town's centre, of one member's
  // size, since the shading is what says how many there are.
  const mine = (dot: Dot) => dot.id === scene.you?.place
  const drawn = shading
    ? scene.dots.filter((dot) => chosen('place', dot.id) || mine(dot))
    : scene.dots
  const sizeOf = (dot: Dot) =>
    dotRadius(shading && !chosen('place', dot.id) ? 1 : dot.members, scene.largest)
  // A dot's radius on the screen in this view (`--m` of `map-spot` in globals.css says the same
  // to the browser): smaller on a small map, larger the further the view is zoomed in.
  const grow = Math.min(1, Math.max(0.7, ppu)) * growth(view)
  const radius = (dot: Dot) => sizeOf(dot) * grow
  const seen = (x: number, y: number) =>
    x >= view.x && x <= view.x + view.width && y >= view.y && y <= view.y + view.height
  const screen = (x: number, y: number) => [(x - view.x) * k, (y - view.y) * k]

  // A local group's square stands centred on its spot, its town's point, also where that lies
  // in a town's dot (`onTop`, below, says which of the two is drawn over the other); several of
  // one town side by side, centred on it together. `x` and `y` are its corner.
  const atSpot = (group: { x: number; y: number }) => `${group.x} ${group.y}`
  const inTown = new Map<string, number>()
  for (const group of scene.groups) inTown.set(atSpot(group), (inTown.get(atSpot(group)) ?? 0) + 1)
  const drawnAt = new Map<string, number>()
  const squares = scene.groups.map((group) => {
    const nth = drawnAt.get(atSpot(group)) ?? 0
    drawnAt.set(atSpot(group), nth + 1)
    return { group, x: (nth - (inTown.get(atSpot(group))! - 1) / 2) * 14 - 5, y: -5 }
  })

  // The squares on the screen, with a margin: what a flag or a name must not cover.
  const squareRects = squares.map(({ group, x, y }): Rect => {
    const [left, top] = screen(group.x, group.y)
    return [left + x - 2, top + y - 2, left + x + 12, top + y + 12]
  })
  const taken: Rect[] = [...squareRects]
  const free = (rect: Rect) => !taken.some((other) => meet(other, rect))

  // The dots in view, where they are on the screen and how large.
  const dots = drawn.filter((dot) => seen(dot.x, dot.y))
  const dotRects = new Map(
    dots.map((dot): [Dot, Rect] => {
      const [[x, y], r] = [screen(dot.x, dot.y), radius(dot)]
      return [dot, [x - r, y - r, x + r, y + r]]
    }),
  )
  const offDots = (rect: Rect, own?: Dot) =>
    !dots.some((dot) => dot !== own && meet(dotRects.get(dot)!, rect))
  // A dot smaller than a square that stands on its middle is drawn over the square, the
  // smaller on top as among the dots, so that both show: the dot opens its town, the square's
  // rim around it the group.
  const onTop = new Set(
    dots.filter((dot) => {
      const [x, y] = screen(dot.x, dot.y)
      return radius(dot) < 6 && squareRects.some(([l, t, r, b]) => x > l && x < r && y > t && y < b)
    }),
  )
  // A small dot is easier to hit than to see: up to 7 pixels around its middle, but never
  // into a larger dot beside it, whose middle would then open the small one, nor over a square.
  const bySize = dots
    .map((dot) => ({ dot, spot: screen(dot.x, dot.y), r: radius(dot) }))
    .sort((a, b) => b.r - a.r)
  const reach = new Map<Dot, number>()
  bySize.forEach((one, index) => {
    let room = onTop.has(one.dot) ? 0 : 7
    for (let larger = 0; larger < index && room > one.r; larger++) {
      const { spot, r } = bySize[larger]
      room = Math.min(room, Math.hypot(one.spot[0] - spot[0], one.spot[1] - spot[1]) - r)
    }
    reach.set(one.dot, px(Math.max(one.r, room)))
  })

  // The flags, the viewer's own ("You") first, then the events': above the spot; below it where
  // that would cover something; and where both would, a pill's height further out, so that a
  // rally in the viewer's own town stands over "You", not on it. Where an event's spot lies in
  // a town's dot, the pill stands clear of the dot, on a longer tip. "You" stands on the
  // viewer's own dot: its tip ends at the dot's edge (`lift`: how far that is from the middle).
  const own = drawn.find(mine)
  // No flag and no name stands on the viewer's own dot or its ring.
  if (own && seen(own.x, own.y)) {
    const [[x, y], r] = [screen(own.x, own.y), radius(own) + 4.5]
    taken.push([x - r, y - r, x + r, y + r])
  }
  const pins = [
    ...(own && scene.you
      ? [
          {
            ...{ id: 'you', name: '', facts: '', path: scene.you.path, x: own.x, y: own.y },
            day: 'You',
            inset: insetOfState(own.state),
            lift: px(radius(own) + 5.5),
          },
        ]
      : []),
    ...scene.events.map((event) => ({ ...event, inset: insetOfState(event.state), lift: 0 })),
  ]
  const flags = pins.map((event) => {
    const [x, y] = screen(event.x, event.y)
    const width = widthOf(event.day) + 16
    const under =
      event.lift === 0
        ? bySize.find(({ spot, r }) => Math.hypot(spot[0] - x, spot[1] - y) < r)
        : undefined
    const tipOf = (up: boolean, out: number) =>
      (under
        ? Math.max(FLAG.tip, (up ? y - under.spot[1] : under.spot[1] - y) + under.r + 3)
        : FLAG.tip) +
      out * (FLAG.height + 2)
    const rect = (up: boolean, out: number): Rect => {
      const near = event.lift + tipOf(up, out)
      return up
        ? [x - width / 2, y - near - FLAG.height, x + width / 2, y - near]
        : [x - width / 2, y + near, x + width / 2, y + near + FLAG.height]
    }
    const sides = [0, 1, 2].flatMap((out) => [
      { up: true, out },
      { up: false, out },
    ])
    const { up, out } = sides.find((side) => free(rect(side.up, side.out))) ?? sides[0]
    taken.push(rect(up, out))
    return { event, width, up, tip: tipOf(up, out) }
  })

  // The towns' names, in a zoomed view: the largest first, beside their dot, below or above
  // it, or at one of its corners, where no flag, no other dot and no other name stands. (The
  // corners are for a city whose sides its neighbours and its flags take: the largest dot of a
  // view around the viewer would otherwise stand without its name.)
  const labels = dots
    .filter((dot) => scene.kind !== 'us' && (scene.kind === 'point' || focus === dot.state))
    // With the shading, the viewer's own mark is no dot of so many: it has no name.
    .filter((dot) => !shading || chosen('place', dot.id))
    .sort((a, b) => b.members - a.members)
    .slice(0, scene.kind === 'point' ? 60 : 24)
    .flatMap((dot) => {
      const [[x, y], r] = [screen(dot.x, dot.y), radius(dot)]
      const width = widthOf(`${dot.name} ${count(dot.members)}`)
      // How far a corner's name stands from the middle, across and down.
      const c = r * 0.7 + 3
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
        { rect: [x + c, y - c - 16, x + c + width, y - c], x: c, y: -c - 4, anchor: 'start' },
        { rect: [x - c - width, y - c - 16, x - c, y - c], x: -c, y: -c - 4, anchor: 'end' },
        { rect: [x + c, y + c, x + c + width, y + c + 16], x: c, y: c + 12, anchor: 'start' },
        { rect: [x - c - width, y + c, x - c, y + c + 16], x: -c, y: c + 12, anchor: 'end' },
      ]
      const side = sides.find(
        ({ rect }) =>
          rect[0] > 2 && rect[2] < view.width * k - 2 && free(rect) && offDots(rect, dot),
      )
      if (!side) return []
      taken.push(side.rect)
      return [{ dot, ...side }]
    })

  /** Whether a state's letters or a district's number have room at a spot of the map. */
  const roomAt = ([x, y]: readonly [number, number]) => {
    const [left, top] = screen(x, y)
    const rect: Rect = [left - 12, top - 8, left + 12, top + 8]
    return free(rect) && offDots(rect)
  }

  // The large ones first, so that a small one beside them can be hit; the viewer's own last,
  // over its neighbours.
  const dotOrder = (a: Dot, b: Dot) => Number(mine(a)) - Number(mine(b)) || b.members - a.members
  const dotMark = (dot: Dot) => {
    const r = sizeOf(dot)
    // The viewer's own dot (Spec, The map, 3): it says "You" and opens their own view, not the
    // town area's.
    const you = mine(dot) ? scene.you : null
    const town = `${dot.name}, ${dot.state}`
    const selected = chosen('place', dot.id) || (you !== null && chosen('you', 'you'))
    return (
      <Link
        key={dot.id}
        href={href(you ? you.path : dot.path)}
        prefetch={false}
        className={`map-px map-spot ${you ? 'is-you' : ''} ${faded(dot.state) ? 'is-far' : ''}`}
        style={at(dot.x, dot.y)}
        tabIndex={tabStop(seen(dot.x, dot.y))}
        aria-label={`${you ? 'You: ' : ''}${town}: ${members(dot.members)}`}
        aria-current={selected ? 'page' : undefined}
        data-tip={you ? `You · ${town}` : town}
        data-facts={members(dot.members)}
        data-testid={`dot-${dot.id}`}
      >
        {(reach.get(dot) ?? 0) > r * grow && (
          <circle r={px(reach.get(dot)! / grow)} className="map-hit" />
        )}
        <circle r={r} className="map-dot" />
        {(you || chosen('place', dot.id)) && (
          <circle r={px(r + 3.5 / grow)} className="map-chosen" />
        )}
      </Link>
    )
  }

  return (
    <svg
      ref={svg}
      viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
      className={`map-svg absolute inset-0 block size-full ${shading ? 'is-shaded' : ''} ${
        scene.kind === 'us' && scene.events.length + scene.groups.length > 6 ? 'is-crowded' : ''
      }`}
      style={sizes(view) as CSSProperties}
      role="group"
      aria-label={`Map: ${scene.name}`}
      onClick={zoomAhead}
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
                      scene={scene}
                    />
                  )
                }
                // With the shading no fill fades (`is-faded` in globals.css).
                const fade =
                  moved && !shading && faded(state.code) !== wasFaded(state.code)
                    ? faded(state.code)
                      ? 'map-dim'
                      : 'map-undim'
                    : ''
                return (
                  <Link
                    key={state.code}
                    href={href(state.path)}
                    prefetch={false}
                    tabIndex={tabStop(inView(STATES[state.code].box, view))}
                    aria-label={`${state.name}: ${numbers(state, shading)}`}
                    data-tip={state.name}
                    data-facts={numbers(state, shading)}
                    data-box={STATES[state.code].box.join(' ')}
                    data-testid={`state-${state.code}`}
                  >
                    {/* Hawaii is islands: the water between them opens it too. */}
                    {state.code === 'HI' && <HitBox box={STATES.HI.box} />}
                    <path
                      d={STATES[state.code].d}
                      className={`map-land ${faded(state.code) ? 'is-faded' : ''} ${fade}`}
                      style={fillOf(state, scene)}
                    />
                  </Link>
                )
              })}
            </g>
            {moved &&
              !shading &&
              before.focus &&
              before.focus !== focus &&
              insetOfState(before.focus) === inset && (
                <Left state={before.focus} wide={before.wide} />
              )}
            {focus && insetOfState(focus) === inset && (
              <Districts
                scene={scene}
                href={href}
                k={k}
                roomAt={roomAt}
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
                if (!roomAt(spot)) return null
                return (
                  <text key={code} className="map-px map-code" style={at(spot[0], spot[1])} y={4}>
                    {code}
                  </text>
                )
              })}
            </g>
            <path className="map-hover" />

            {scene.ring && shown && scene.inset === inset && (
              <>
                <path d={scene.ring} className="map-ring-under" />
                <path d={scene.ring} className="map-ring" data-testid="ring" />
              </>
            )}

            <g data-testid={inset === 'lower48' ? 'map-dots' : undefined}>
              {within(drawn)
                .filter((dot) => !onTop.has(dot))
                .sort(dotOrder)
                .map(dotMark)}
            </g>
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
                    {dot.name} <tspan className="map-label-count">{count(dot.members)}</tspan>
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
                    tabIndex={tabStop(seen(group.x, group.y))}
                    aria-label={`${group.name}: ${group.facts}`}
                    aria-current={chosen('group', group.id) ? 'page' : undefined}
                    data-tip={group.name}
                    data-facts={group.facts}
                    data-testid={`group-${group.id}`}
                  >
                    <rect x={x - 3} y={y - 3} width={16} height={16} className="map-hit" />
                    <rect
                      x={x}
                      y={y}
                      width={10}
                      height={10}
                      rx={2.5}
                      className={`map-group ${group.open ? 'is-open' : ''}`}
                    />
                    {chosen('group', group.id) && (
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
            <g>
              {within(drawn)
                .filter((dot) => onTop.has(dot))
                .sort(dotOrder)
                .map(dotMark)}
            </g>
            <g data-testid={inset === 'lower48' ? 'map-events' : undefined}>
              {flags
                .filter(({ event }) => event.inset === inset)
                // "You" last: over the tip of a flag that stands further out.
                .sort((a, b) => a.event.lift - b.event.lift)
                .map(({ event, width, up, tip }) => {
                  const you = event.lift > 0
                  const selected = chosen(you ? 'you' : 'event', event.id)
                  const pill = (
                    <>
                      {/* The pill is what is hit, not its tip: the dot below stays a dot's. */}
                      <rect
                        x={-width / 2}
                        y={up ? -tip - FLAG.height : tip}
                        width={width}
                        height={FLAG.height}
                        className="map-hit map-day"
                      />
                      <path d={flagPath(width, up, tip)} className="map-day" />
                      <text y={up ? -tip - 5 : tip + 13} textAnchor="middle" className="map-day">
                        {event.day}
                      </text>
                    </>
                  )
                  // The word on the viewer's own dot: the dot's link says it to the keyboard
                  // and to a screen reader, so this one is the mouse's and the finger's alone.
                  if (you) {
                    return (
                      <Link
                        key="you"
                        href={href(event.path)}
                        prefetch={false}
                        className={`map-px map-flag is-you ${selected ? 'is-selected' : ''}`}
                        style={at(event.x, event.y)}
                        tabIndex={-1}
                        aria-hidden="true"
                        data-testid="you-mark"
                      >
                        <g transform={`translate(0 ${up ? -event.lift : event.lift})`}>{pill}</g>
                      </Link>
                    )
                  }
                  return (
                    <Link
                      key={event.id}
                      href={href(event.path)}
                      prefetch={false}
                      className={`map-px map-mark map-flag ${selected ? 'is-selected' : ''}`}
                      style={at(event.x, event.y)}
                      tabIndex={tabStop(seen(event.x, event.y))}
                      aria-label={`${event.name}: ${event.facts}`}
                      aria-current={selected ? 'page' : undefined}
                      data-tip={event.name}
                      data-facts={event.facts}
                      data-testid={`event-${event.id}`}
                    >
                      {pill}
                      <rect
                        x={-10}
                        y={up ? -15 : 4}
                        width={20}
                        height={11}
                        className="map-hit map-small"
                      />
                      <path d={flagPath(20, up, 4, true)} className="map-small" />
                    </Link>
                  )
                })}
            </g>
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
