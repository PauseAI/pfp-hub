// `npm run generate-map`: rewrites lib/map/, what the map page draws and counts with (the
// vault's task "add a events and groups map", Spec, Terms and The map), from the Census Bureau's
// files, which are public domain:
//
// - `states.json`: every state's outline for the whole US (the cartographic file at
//   1:20,000,000, simplified), its bounds and a spot for its label.
// - `districts/<state>.json`: a state's congressional districts of the 120th Congress (TIGER/Line
//   2026, clipped to the shoreline of the 1:500,000 file and simplified to 150 m), and, where
//   it has several, the state's own outline made of the same lines, so that they leave no
//   slivers.
// - `districts-wide/<state>.json`: the same, simplified to 400 m, for the view of the whole
//   state, which is not zoomed far enough to show more: a third of the bytes. Only of the
//   states that are large on the map (`wide` in `states.json`); a small state's view takes
//   the fine file.
// - `places.json`: the places people are counted in: the regions of ZIP codes that share their
//   first three digits, merged where they are the same town's, each with a fixed centre.
// - `zips.json`: for the server alone, each ZIP code's district (the one that holds its
//   internal point) and each ZIP code region's place.
//
// Everything is projected here, ahead of time (lib/projection.ts): the browser gets path
// strings in the frame of 975 by 610. mapshaper (MPL-2.0) merges, clips and simplifies, through
// `npx`, so that it is no dependency of the hub. Needs the network (45 MB of downloads) and a
// minute. `-- --dir <folder>` keeps the downloads there and uses what it finds, for a
// second run. Rerun when the Census publishes new districts, or the ZIP files of lib/ change.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { DistrictFile, PlaceRow, StateFile, ZipFile } from '@/lib/map'
import { insetOfState, project, type Point } from '@/lib/projection'
import centroidData from '@/lib/zip-centroids.json'
import townData from '@/lib/zip-towns.json'
import { milesApart, stateName, stateOfZip } from '@/lib/zip'

const MAPSHAPER = 'mapshaper@0.6.121'
const CENSUS = 'https://www2.census.gov/geo'
const STATES = `${CENSUS}/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip`
const LAND = `${CENSUS}/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip`
const districtsOf = (fips: string) => `${CENSUS}/tiger/TIGER2026/CD/tl_2026_${fips}_cd120.zip`
// How many people lived in each ZIP code area in 2010: what scripts/generate-zip-towns.ts
// names the towns with.
const PEOPLE_2010 = `${CENSUS}/docs/maps-data/data/rel/zcta_place_rel_10.txt`

// The 50 states and DC by their FIPS codes: the map has no territories.
// prettier-ignore
const FIPS: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT',
  '10': 'DE', '11': 'DC', '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL',
  '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME', '24': 'MD',
  '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE',
  '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD',
  '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV',
  '55': 'WI', '56': 'WY',
}
const ON_MAP = new Set(Object.values(FIPS))

const centroids: Record<string, number[]> = centroidData
const towns: Record<string, string> = townData

/** Two same-named towns of one state are one place only this close to each other. */
const SAME_TOWN_MILES = 40

/** How far the districts' lines are simplified, in metres: fine enough for a city's district. */
const DETAIL_M = 150

/**
 * How far they are simplified for the view of a whole state, in metres, and how far such a
 * view may be zoomed in for that to do: about half a pixel there. A smaller state's view takes
 * the fine lines.
 */
const WIDE_M = 400
const WIDE_ZOOM = 8

const ALASKA = '02'

const OUT = 'lib/map'

// --- Downloads and mapshaper ---

async function download(url: string, folder: string): Promise<string> {
  const file = join(folder, url.slice(url.lastIndexOf('/') + 1))
  if (existsSync(file)) return file
  mkdirSync(folder, { recursive: true })
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url)
    if (response.ok) {
      writeFileSync(file, Buffer.from(await response.arrayBuffer()))
      return file
    }
    if (attempt === 3) throw new Error(`${url}: ${response.status}`)
  }
}

/**
 * mapshaper with room for the districts of the whole country at full detail. It ends without
 * an error's status where a command fails, so what it was to write is looked for.
 */
function mapshaper(writes: string[], ...args: string[]): void {
  execFileSync('npx', ['--yes', '-p', MAPSHAPER, 'mapshaper-xl', '3gb', ...args], {
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  for (const file of writes) if (!existsSync(file)) throw new Error(`mapshaper wrote no ${file}`)
}

// --- Geometry: GeoJSON in degrees to path strings in the frame ---

type Ring = [lon: number, lat: number][]
type Feature = {
  properties: Record<string, string>
  geometry: { type: string; coordinates: Ring[] | Ring[][] } | null
}

function featuresOf(file: string): Feature[] {
  return (JSON.parse(readFileSync(file, 'utf8')) as { features: Feature[] }).features
}

function ringsOf({ geometry }: Feature): Ring[] {
  if (!geometry) return []
  return geometry.type === 'Polygon'
    ? (geometry.coordinates as Ring[])
    : (geometry.coordinates as Ring[][]).flat()
}

/** What a shape of the map is: its path, its bounds, and the middle of its largest part. */
type Shape = { d: string; box: [number, number, number, number]; at: Point }

/**
 * A feature's rings as one path of the frame, to `decimals` of its units: relative lines, the
 * shortest way to write them. A ring that is no area any more at that precision is left out.
 * Of Hawaii only the eight main islands: the islets northwest of them would lie in Alaska's
 * inset.
 */
function shapeOf(rings: Ring[], state: string, decimals: number): Shape {
  const unit = 10 ** decimals
  const text = (value: number) => {
    const digits = String(Math.abs(value)).padStart(decimals + 1, '0')
    const whole = digits.slice(0, -decimals).replace(/^0$/, '')
    const part = digits.slice(-decimals).replace(/0+$/, '')
    return `${value < 0 ? '-' : ''}${whole}${part && `.${part}`}` || '0'
  }
  const inset = insetOfState(state)
  let d = ''
  const box: Shape['box'] = [Infinity, Infinity, -Infinity, -Infinity]
  let largest = { area: 0, at: [0, 0] as Point }
  for (const ring of rings) {
    if (state === 'HI' && ring.every(([lon]) => lon < -160.6)) continue
    const points: [number, number][] = []
    for (const [lon, lat] of ring) {
      const [x, y] = project(lat, lon, inset).map((value) => Math.round(value * unit))
      const last = points.at(-1)
      if (!last || last[0] !== x || last[1] !== y) points.push([x, y])
    }
    // GeoJSON closes a ring with its first point; `z` does that.
    if (
      points.length > 1 &&
      points[0][0] === points.at(-1)![0] &&
      points[0][1] === points.at(-1)![1]
    )
      points.pop()
    // Twice the area and the centroid, by the shoelace formula.
    let [area, cx, cy] = [0, 0, 0]
    points.forEach(([x, y], index) => {
      const [nx, ny] = points[(index + 1) % points.length]
      const cross = x * ny - nx * y
      area += cross
      cx += (x + nx) * cross
      cy += (y + ny) * cross
    })
    if (points.length < 3 || area === 0) continue
    if (Math.abs(area) > largest.area) {
      largest = { area: Math.abs(area), at: [cx / (3 * area) / unit, cy / (3 * area) / unit] }
    }
    let part = `M${text(points[0][0])} ${text(points[0][1])}l`
    points.slice(1).forEach(([x, y], index) => {
      const [dx, dy] = [text(x - points[index][0]), text(y - points[index][1])]
      // A minus sign separates two numbers as well as a space does.
      part += `${index > 0 && !dx.startsWith('-') ? ' ' : ''}${dx}${dy.startsWith('-') ? '' : ' '}${dy}`
    })
    d += `${part}z`
    for (const [x, y] of points) {
      box[0] = Math.min(box[0], x / unit)
      box[1] = Math.min(box[1], y / unit)
      box[2] = Math.max(box[2], x / unit)
      box[3] = Math.max(box[3], y / unit)
    }
  }
  if (!d) throw new Error(`A shape of ${state} is no area at ${decimals} decimals`)
  const round = (value: number) => Math.round(value * 100) / 100
  return { d, box, at: [round(largest.at[0]), round(largest.at[1])] }
}

// --- Places ---

/** The middle of some ZIP code areas, each weighing as many people as lived there in 2010. */
function middleOf(zips: string[], people: Map<string, number>): [number, number] {
  let [lat, lon, weight] = [0, 0, 0]
  for (const zip of zips) {
    // An area the 2010 file does not know weighs as one person: it still has a spot.
    const count = people.get(zip) || 1
    lat += centroids[zip][0] * count
    lon += centroids[zip][1] * count
    weight += count
  }
  return [lat / weight, lon / weight]
}

const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

type Region = {
  prefix: string
  town: string
  state: string
  /** All its ZIP code areas, and those of its town. */
  zips: string[]
  own: string[]
  middle: number[]
}

/**
 * The places (the Spec's town areas: Terms, 3): each region of ZIP codes that share their
 * first three digits is named after the town that holds most of its people (an earlier design had
 * the town of its most populous ZIP code area, which names Ann Arbor's region after Taylor and
 * Boston's after Malden, each one large ZIP code area beside a city of several); regions of
 * the same town and state that lie close to each other are one place. Its centre is the middle
 * of that town's ZIP code areas, by their people: fixed, whoever signed up there. Also: which
 * place each region belongs to, and all ZIP code areas by their region.
 */
function placesOf(people: Map<string, number>) {
  const byPrefix = new Map<string, string[]>()
  for (const zip of Object.keys(centroids).sort()) {
    const prefix = zip.slice(0, 3)
    byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), zip])
  }
  const regions: Region[] = []
  for (const [prefix, zips] of byPrefix) {
    const named = zips.filter((zip) => towns[zip] && ON_MAP.has(stateOfZip(zip) ?? ''))
    if (named.length === 0) continue
    // The town that holds most of the region's people, of all its ZIP code areas together.
    const sizes = new Map<string, number>()
    for (const zip of named) {
      const key = `${towns[zip]}|${stateOfZip(zip)}`
      sizes.set(key, (sizes.get(key) ?? 0) + (people.get(zip) ?? 0))
    }
    const [town, state] = [...sizes]
      .reduce((best, size) => (size[1] > best[1] ? size : best))[0]
      .split('|')
    // Its ZIP code areas, around the most populous of them: one ZIP code region can hold two
    // towns of one name (Hawaii's has a Kailua on two islands), whose middle would be neither.
    const all = named.filter((zip) => towns[zip] === town && stateOfZip(zip) === state)
    const main = all.reduce((best, zip) =>
      (people.get(zip) ?? 0) > (people.get(best) ?? 0) ? zip : best,
    )
    const own = all.filter((zip) => milesApart(centroids[zip], centroids[main]) <= SAME_TOWN_MILES)
    regions.push({ prefix, town, state, zips, own, middle: middleOf(own, people) })
  }
  // Regions of one town, joined where one is near another of them.
  const groups: Region[][] = []
  for (const region of regions) {
    const near = groups.filter(
      (group) =>
        group[0].town === region.town &&
        group[0].state === region.state &&
        group.some((other) => milesApart(other.middle, region.middle) <= SAME_TOWN_MILES),
    )
    for (const group of near) groups.splice(groups.indexOf(group), 1)
    groups.push([...near.flat(), region])
  }
  // A region of one ZIP code area alone is no place of its own (nothing is counted per ZIP
  // code): it is counted with the nearest place of its state.
  const alone = groups.filter((group) => group.length === 1 && group[0].zips.length === 1)
  const kept = groups
    .filter((group) => !alone.includes(group))
    .sort((a, b) => a[0].prefix.localeCompare(b[0].prefix))
  const taken = new Set<string>()
  const places: Omit<PlaceRow, 'district'>[] = []
  const placeOfPrefix = new Map<string, number>()
  for (const group of kept) {
    const { town, state } = group[0]
    const [lat, lon] = middleOf(
      group.flatMap(({ own }) => own),
      people,
    )
    const plain = `${slugOf(town)}-${state.toLowerCase()}`
    // A second place of the same town and state, far from the first, by its first region.
    const id = taken.has(plain) ? `${plain}-${group[0].prefix}` : plain
    taken.add(id)
    const [x, y] = project(lat, lon).map((value) => Math.round(value * 100) / 100)
    for (const { prefix } of group) placeOfPrefix.set(prefix, places.length)
    const round = (value: number) => Math.round(value * 1000) / 1000
    places.push({ id, name: town, state, lat: round(lat), lon: round(lon), x, y })
  }
  for (const [{ prefix, state, middle }] of alone) {
    const miles = (place: (typeof places)[number]) => milesApart(middle, [place.lat, place.lon])
    const nearest = places
      .filter((place) => place.state === state)
      .reduce((best, place) => (miles(place) < miles(best) ? place : best))
    placeOfPrefix.set(prefix, places.indexOf(nearest))
  }
  return { places, placeOfPrefix, byPrefix }
}

// --- The run ---

const sizes: string[] = []

function write(file: string, value: unknown): void {
  const text = JSON.stringify(value) + '\n'
  writeFileSync(join(OUT, file), text)
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
  sizes.push(
    `${file.padEnd(20)} ${kb(text.length).padStart(10)} ${kb(gzipSync(text).length).padStart(10)} gzipped`,
  )
}

async function main() {
  const at = process.argv.indexOf('--dir')
  const kept = at > 0 ? process.argv[at + 1] : null
  const dir = kept ?? mkdtempSync(join(tmpdir(), 'map-'))
  const work = join(dir, 'work')
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  try {
    console.log('Downloading the Census files…')
    const states = await download(STATES, join(dir, 'states'))
    const land = await download(LAND, join(dir, 'land'))
    const peopleFile = await download(PEOPLE_2010, join(dir, 'people'))
    const districtFiles: string[] = []
    for (const fips of Object.keys(FIPS)) {
      districtFiles.push(await download(districtsOf(fips), join(dir, 'districts')))
    }

    const people = new Map<string, number>()
    for (const line of readFileSync(peopleFile, 'utf8').split('\n').slice(1)) {
      const cells = line.split(',')
      // ZCTA5 and ZPOP: the same number on each of an area's lines.
      if (cells[0]) people.set(cells[0], Number(cells[9]))
    }
    if (people.size < 25_000) throw new Error(`Fewer ZIP code areas than expected: ${people.size}`)
    const { places, placeOfPrefix, byPrefix } = placesOf(people)

    // The spots whose district is asked: every ZIP code area's internal point, every region's
    // middle (lib/zip.ts puts a ZIP code without an area of its own there) and every place.
    const spots = ['id,lat,lon']
    for (const [zip, [lat, lon]] of Object.entries(centroids)) spots.push(`z${zip},${lat},${lon}`)
    for (const [prefix, zips] of byPrefix) {
      const lat = zips.reduce((sum, zip) => sum + centroids[zip][0], 0) / zips.length
      const lon = zips.reduce((sum, zip) => sum + centroids[zip][1], 0) / zips.length
      spots.push(`r${prefix},${lat},${lon}`)
    }
    places.forEach((place, index) => spots.push(`p${index},${place.lat},${place.lon}`))
    writeFileSync(join(work, 'spots.csv'), spots.join('\n') + '\n')

    console.log('Simplifying the states…')
    mapshaper(
      [join(work, 'states.geojson')],
      ...['-i', states],
      ...['-filter', 'STATEFP < "57"'],
      ...['-simplify', '30%', 'keep-shapes'],
      ...['-o', join(work, 'states.geojson'), 'precision=0.001'],
    )

    console.log('Merging, clipping and simplifying the districts…')
    const written = (...files: string[]) => files.map((file) => join(work, file))
    mapshaper(
      written(
        'spots-districts.csv',
        'districts.geojson',
        'outlines.geojson',
        'districts-wide.geojson',
        'outlines-wide.geojson',
      ),
      ...['-i', ...districtFiles, 'combine-files'],
      ...['-merge-layers', 'force', 'target=*', 'name=districts'],
      // "ZZ" is water that belongs to no district.
      ...['-filter', 'CD120FP !== "ZZ"', 'target=districts'],
      // Each spot's district, from the districts as the Census draws them, water included.
      ...['-i', join(work, 'spots.csv'), 'name=spots', 'string-fields=id'],
      ...['-points', 'x=lon', 'y=lat', 'target=spots'],
      ...['-join', 'districts', 'target=spots', 'fields=STATEFP,CD120FP'],
      ...['-o', 'target=spots', join(work, 'spots-districts.csv')],
      // Alaska apart, below.
      ...['-filter', `STATEFP !== "${ALASKA}"`, 'target=districts'],
      ...['-i', land, 'name=land'],
      ...['-clip', 'land', 'target=districts'],
      ...['-simplify', `interval=${DETAIL_M}`, 'keep-shapes', 'target=districts'],
      ...['-clean', 'target=districts'],
      ...['-o', 'target=districts', join(work, 'districts.geojson'), 'precision=0.00001'],
      // A state's outline of the same lines as its districts.
      ...['-dissolve', 'STATEFP', '+', 'target=districts', 'name=outlines'],
      ...['-o', 'target=outlines', join(work, 'outlines.geojson'), 'precision=0.00001'],
      // The same again, simplified further, for the view of a whole state.
      ...['-simplify', `interval=${WIDE_M}`, 'keep-shapes', 'target=districts'],
      ...['-clean', 'target=districts'],
      ...['-o', 'target=districts', join(work, 'districts-wide.geojson'), 'precision=0.00001'],
      ...['-dissolve', 'STATEFP', 'target=districts', 'name=outlines-wide'],
      ...['-o', 'target=outlines-wide', join(work, 'outlines-wide.geojson'), 'precision=0.00001'],
    )
    // Alaska is drawn at 0.35 of the scale and is a third of the country's coast: as fine on
    // the map as the others when simplified three times as far, and without its smallest islets.
    mapshaper(
      written('alaska.geojson', 'alaska-wide.geojson'),
      ...['-i', districtsOf(ALASKA).replace(/.*\//, `${join(dir, 'districts')}/`)],
      ...['-i', land, 'name=land'],
      ...['-clip', 'land', `target=tl_2026_${ALASKA}_cd120`],
      ...['-simplify', `interval=${DETAIL_M * 3}`, 'keep-shapes'],
      ...['-filter-islands', 'min-area=2km2'],
      ...['-clean'],
      ...['-o', join(work, 'alaska.geojson'), 'precision=0.00001'],
      ...['-simplify', `interval=${WIDE_M * 3}`, 'keep-shapes'],
      ...['-clean'],
      ...['-o', join(work, 'alaska-wide.geojson'), 'precision=0.00001'],
    )

    rmSync(OUT, { recursive: true, force: true })
    mkdirSync(join(OUT, 'districts'), { recursive: true })
    mkdirSync(join(OUT, 'districts-wide'), { recursive: true })

    const stateFile: StateFile = {}
    for (const feature of featuresOf(join(work, 'states.geojson'))) {
      const state = FIPS[feature.properties.STATEFP]
      stateFile[state] = { name: stateName(state), ...shapeOf(ringsOf(feature), state, 1) }
    }
    if (Object.keys(stateFile).length !== 51) throw new Error('Not 51 states')

    // A district's code: "NY-12", and "AK-AL" for a state's one district at large (DC's delegate
    // too, which the Census numbers 98).
    const codeOf = (fips: string, district: string) =>
      `${FIPS[fips]}-${district === '00' || district === '98' ? 'AL' : Number(district)}`
    const order = (a: string, b: string) =>
      a.slice(0, 2).localeCompare(b.slice(0, 2)) ||
      (Number(a.slice(3)) || 0) - (Number(b.slice(3)) || 0)
    /** Every state's districts of one detail: the files of the districts, of the outlines. */
    const districtFilesOf = (districts: string[], outlineFile: string) => {
      const outlines = new Map(
        featuresOf(join(work, outlineFile)).map((feature) => [
          FIPS[feature.properties.STATEFP],
          feature,
        ]),
      )
      const byState = new Map<string, [string, Shape][]>()
      for (const feature of districts.flatMap((file) => featuresOf(join(work, file)))) {
        const { STATEFP, CD120FP } = feature.properties
        const state = FIPS[STATEFP]
        const shape = shapeOf(ringsOf(feature), state, 2)
        byState.set(state, [...(byState.get(state) ?? []), [codeOf(STATEFP, CD120FP), shape]])
      }
      const codes = [...byState.values()].flatMap((list) => list.map(([code]) => code)).sort(order)
      if (byState.size !== 51 || codes.length !== 436) {
        throw new Error(`Not 436 districts in 51 states: ${codes.length} in ${byState.size}`)
      }
      const files = [...byState]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([state, list]): [string, DistrictFile] => {
          // A state of one district is that district: its outline is not written twice.
          const whole = list.length === 1 ? null : shapeOf(ringsOf(outlines.get(state)!), state, 2)
          const file = {
            outline: whole?.d ?? null,
            box: whole?.box ?? list[0][1].box,
            districts: Object.fromEntries(list.sort(([a], [b]) => order(a, b))),
          }
          return [state, file]
        })
      return { codes, files }
    }
    const fine = districtFilesOf(['districts.geojson', 'alaska.geojson'], 'outlines.geojson')
    const { codes } = fine
    for (const [state, file] of fine.files) write(`districts/${state}.json`, file)
    const wide = districtFilesOf(
      ['districts-wide.geojson', 'alaska-wide.geojson'],
      'outlines-wide.geojson',
    )
    for (const [state, file] of wide.files) {
      // Only where the state's own view is not zoomed in further than the wide lines bear.
      const [x0, y0, x1, y1] = file.box
      if (Math.min(975 / (x1 - x0), 610 / (y1 - y0)) / 1.16 >= WIDE_ZOOM) continue
      write(`districts-wide/${state}.json`, file)
      stateFile[state].wide = true
    }
    write(
      'states.json',
      Object.fromEntries(Object.entries(stateFile).sort(([a], [b]) => a.localeCompare(b))),
    )

    const [head, ...lines] = readFileSync(join(work, 'spots-districts.csv'), 'utf8').split('\n')
    const [idAt, fipsAt, districtAt] = ['id', 'STATEFP', 'CD120FP'].map((name) =>
      head.trim().split(',').indexOf(name),
    )
    if (idAt < 0 || fipsAt < 0 || districtAt < 0) throw new Error(`Unexpected columns: ${head}`)
    const found = new Map<string, number>()
    for (const line of lines) {
      const cells = line.trim().split(',')
      const [id, fips, district] = [cells[idAt], cells[fipsAt], cells[districtAt]]
      if (id && fips && district) found.set(id, codes.indexOf(codeOf(fips, district)))
    }
    const placeRows: PlaceRow[] = places.map((place, index) => {
      const district = found.get(`p${index}`)
      if (district === undefined) throw new Error(`${place.id} lies in no district`)
      return { ...place, district: codes[district] }
    })
    write('places.json', placeRows)

    const zipFile: ZipFile = { districts: codes, zips: {}, regions: {} }
    const onMap = Object.keys(centroids).filter((zip) => ON_MAP.has(stateOfZip(zip) ?? ''))
    for (const zip of onMap.sort()) {
      const district = found.get(`z${zip}`)
      if (district !== undefined) zipFile.zips[zip] = district
    }
    for (const prefix of [...byPrefix.keys()].sort()) {
      const place = placeOfPrefix.get(prefix)
      if (place === undefined) continue
      // A region whose middle lies in no district (Hawaii's, between the islands) has its
      // place's.
      const district = found.get(`r${prefix}`) ?? codes.indexOf(placeRows[place].district)
      zipFile.regions[prefix] = [place, district]
    }
    write('zips.json', zipFile)

    const withDistrict = Object.keys(zipFile.zips).length
    console.log(`\n${placeRows.length} places of ${Object.keys(zipFile.regions).length} regions`)
    console.log(`${withDistrict} of ${onMap.length} ZIP code areas lie in one of 436 districts`)
    console.log(`\n${OUT}/${' '.repeat(18)}raw\n${sizes.join('\n')}`)
  } finally {
    if (!kept) rmSync(dir, { recursive: true, force: true })
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
