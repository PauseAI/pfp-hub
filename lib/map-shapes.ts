// The map's shapes and how a view frames them (the vault's task "add a events and groups map",
// Spec, The map): the states' outlines that `npm run generate-map` drew ahead of time, a
// state's districts on demand, the view each selection zooms to, how a dot is sized and how an
// area is shaded. Pure, and small enough for the browser: the map (components/map-view.tsx) draws from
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
 * time, so that the map can wait for it while it renders (`use`). Where the browser cannot fetch
 * them (a phone that lost its connection), the state is drawn without districts until the page
 * is loaded again, and the page goes on: its panel still lists them.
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
    shapes = file.then(
      (read) => {
        const { outline, box, districts } = read.default as DistrictFile
        // A state of one district is that district.
        return { outline: outline ?? Object.values(districts)[0].d, box, districts }
      },
      () => ({ outline: STATES[state].d, box: STATES[state].box, districts: {} }),
    )
    loaded.set(key, shapes)
  }
  return shapes
}

export const round = (value: number) => Math.round(value * 100) / 100

// --- Views (Spec, The views) ---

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

// --- Sizes (Spec, The map, 4.1) ---

/**
 * A dot's radius in pixels while the whole US shows on a desktop (the map scales it with the
 * screen and the zoom): its area is proportional to its members. The largest dot of the map
 * (`largest`, the most members of any town area) is at most 18, so that a city is no blob over
 * its neighbours, a dot of one member at most 3.5, so that it is seen on a sparse map; none is
 * under 1.75.
 */
export function dotRadius(count: number, largest: number): number {
  const one = Math.min(3.5, 18 / Math.sqrt(Math.max(1, largest)))
  return round(Math.max(1.75, one * Math.sqrt(count)))
}

// --- The shading (Spec, The map, 4.2) ---

/**
 * The shading's scale: the shares (members per million residents) at its two ends. Fixed here,
 * not taken from the data, so that an area has the same fill in every view and on every day
 * its share is the same. Its ends are set for the hub's size on 2026-11-29, about 35 members,
 * so that the map looks alive now, and are raised by hand as the hub grows: `least` lies just
 * under the smallest share there can be, one member in California (0.025), so that a state
 * with a single member is already clearly shaded; `most`, from where on the fill is darkest,
 * is a district of 8 members, which no area of a hub of that size has.
 */
export const SCALE = { least: 0.02, most: 10 }

/**
 * Where a share lies on the scale, from 0 (`SCALE.least`) to 1 (`SCALE.most` and anything
 * above), by its logarithm: twice the share is the same step darker wherever on the scale, so
 * that an area gets darker with every member it gains and large numbers still differ. Null for
 * an area without a member, which stays plain land.
 */
export function shadeOf(share: number): number | null {
  if (share <= 0) return null
  const part = Math.log(share / SCALE.least) / Math.log(SCALE.most / SCALE.least)
  return Math.min(1, Math.max(0, part))
}

/** How much of the fill is ink at each end of the scale, in hundredths: the rest is paper. */
export const SHADE = { least: 14, most: 86 }

/** The fill of a step of the scale, 0 to 1: without steps, ink in paper. */
export function shadeFill(step: number): string {
  const ink = round(SHADE.least + (SHADE.most - SHADE.least) * step)
  return `color-mix(in srgb, var(--color-ink) ${ink}%, var(--color-paper))`
}

/** A share as the pages say it, to two digits: "0.05", "1.5", "38", "1,200". */
export function shareLabel(share: number): string {
  return share.toLocaleString('en-US', { maximumSignificantDigits: 2 })
}
