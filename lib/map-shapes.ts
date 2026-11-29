// The map's shapes and how a view frames them (the vault's task "add a events and groups map",
// merged spec 2): the states' outlines that `npm run generate-map` drew ahead of time, a
// state's districts on demand, the view each selection zooms to, and how a dot and a shade are
// sized. Pure, and small enough for the browser: the map (components/map-view.tsx) draws from
// it there. What counts people and knows every ZIP code is lib/map.ts, the server's alone,
// which hands all of this on.
import stateData from './map/states.json'
import { FRAME, type Point } from './projection'

/** The bounds of a shape, in the frame's units: left, top, right, bottom. */
export type Box = [x0: number, y0: number, x1: number, y1: number]

/** What a view of the map shows: an `<svg>`'s `viewBox`. */
export type ViewBox = { x: number; y: number; width: number; height: number }

/** A shape of the map: its path (`d`), its bounds, and the middle of its largest part. */
export type Shape = { d: string; box: Box; at: Point }

// The files of lib/map/, as scripts/generate-map.ts writes them.
export type StateFile = Record<string, Shape & { name: string; wide?: true }>
export type DistrictFile = {
  /** The state's outline, of the same lines as its districts; none where it has one district. */
  outline: string | null
  box: Box
  districts: Record<string, Shape>
}

/** A state's districts as the map draws them: `outline` is the state's own, always. */
export type DistrictShapes = { outline: string; box: Box; districts: Record<string, Shape> }

/**
 * The 50 states and DC by their two letters, each with its name, its outline for the whole US
 * (to a tenth of a unit), its bounds and a spot for its label, and whether it has districts
 * drawn for its own whole view (`wide`). The map has no territories.
 */
export const STATES = stateData as unknown as StateFile

/** Whether these two letters are a state of the map: "NY", not "PR". */
export function isState(code: string): boolean {
  return Object.hasOwn(STATES, code)
}

const loaded = new Map<string, Promise<DistrictShapes>>()

/**
 * A state's districts, each with its path (to a hundredth of a unit), and the state's own
 * outline made of the same lines: what the state's view and its districts' views draw. `wide`
 * asks for the lines of the whole state's view, simplified further and a third of the bytes,
 * where the state has them (`STATES[state].wide`: a large one); a district's view takes the
 * fine ones. Read when a state is in view, never all at once, and once: the same promise every
 * time, so that the map can wait for it while it renders (`use`).
 */
export function districtsOf(state: string, wide = false): Promise<DistrictShapes> {
  if (!isState(state)) throw new Error(`No state ${state}`)
  const coarse = wide && STATES[state].wide === true
  const key = `${state} ${coarse}`
  let shapes = loaded.get(key)
  if (!shapes) {
    const file = coarse
      ? import(`./map/districts-wide/${state}.json`)
      : import(`./map/districts/${state}.json`)
    shapes = file.then((read) => {
      const { outline, box, districts } = read.default as DistrictFile
      // A state of one district is that district.
      return { outline: outline ?? Object.values(districts)[0].d, box, districts }
    })
    loaded.set(key, shapes)
  }
  return shapes
}

export const round = (value: number) => Math.round(value * 100) / 100

// --- Views (merged spec 2.3) ---

/** The whole US: the frame. */
export const US_VIEW: ViewBox = { x: 0, y: 0, width: FRAME.width, height: FRAME.height }

/**
 * The view that shows a shape whole: its bounds with a margin around them (`margin` of the
 * longer side, on each side), widened or heightened to the frame's proportions, so that every
 * view fills the same rectangle and one glides into the next.
 */
export function viewOf([x0, y0, x1, y1]: Box, margin = 0.08): ViewBox {
  const pad = margin * Math.max(x1 - x0, y1 - y0)
  const [width, height] = [x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
  const scale = Math.max(width / FRAME.width, height / FRAME.height)
  const [w, h] = [FRAME.width * scale, FRAME.height * scale]
  return {
    x: round((x0 + x1) / 2 - w / 2),
    y: round((y0 + y1) / 2 - h / 2),
    width: round(w),
    height: round(h),
  }
}

/** How much larger than in the whole US a view shows things: 1 for the US. */
export function zoomOf(view: ViewBox): number {
  return FRAME.width / view.width
}

/** Whether a shape's bounds reach into a view: what a zoomed view has to draw at all. */
export function inView([x0, y0, x1, y1]: Box, view: ViewBox): boolean {
  return x1 >= view.x && x0 <= view.x + view.width && y1 >= view.y && y0 <= view.y + view.height
}

// --- Sizes (merged spec 2.2, 7.1) ---

/**
 * A dot's radius in pixels while the whole US shows on a desktop (the map scales it with the
 * screen and the zoom): its area is proportional to its count. The largest dot of the map
 * (`largest`, the highest count of any place) is at most 18, so that a city is no blob over its
 * neighbours, a dot of one person at most 3.5, so that it is seen on a sparse map; none is
 * under 1.75.
 */
export function dotRadius(count: number, largest: number): number {
  const one = Math.min(3.5, 18 / Math.sqrt(Math.max(1, largest)))
  return round(Math.max(1.75, one * Math.sqrt(count)))
}

/**
 * PROTOTYPE: the steps of the shading that the page's switch shows in the dots' place (merged
 * spec 7.1): the lowest count of each, from "none" up.
 */
export const SHADES = [0, 1, 3, 10, 30, 100] as const

/** PROTOTYPE: the step a count is shaded in: 0 for none, up to 5 for 100 and more. */
export function shadeOf(count: number): number {
  return SHADES.findLastIndex((least) => count >= least)
}
