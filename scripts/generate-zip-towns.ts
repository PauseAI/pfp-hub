// `npm run generate-zip-towns`: rewrites lib/zip-towns.json from the Census Bureau's files:
// for each ZIP code tabulation area, the town it is known by, which People and a profile show
// beside the state (the project ",create hub v2", Spec 16). The town is the Census place (a
// city, town, village or CDP) of the ZIP code's own state in which most of the area's people
// lived in 2010, the last census that counted them by part; for an area that the 2010 file
// does not know, the place that covers most of its land in 2020. A name loses the Census's
// word for its kind ("Asheville city" is "Asheville"). An area without a place, the country
// between towns, has none: the pages show the state. Rerun only when the Census publishes new
// areas.
import { writeFileSync } from 'node:fs'
import { stateOfZip } from '@/lib/zip'

const PLACES_2020 =
  'https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_place20_natl.txt'
const PEOPLE_2010 = 'https://www2.census.gov/geo/docs/maps-data/data/rel/zcta_place_rel_10.txt'

// The two-letter code of each state's FIPS code, the first two digits of a place's.
const STATES = Object.fromEntries(
  (
    '01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY ' +
    '22LA 23ME 24MD 25MA 26MI 27MN 28MS 29MO 30MT 31NE 32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH ' +
    '40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX 49UT 50VT 51VA 53WA 54WV 55WI 56WY 60AS 66GU 69MP ' +
    '72PR 78VI'
  )
    .split(' ')
    .map((entry) => [entry.slice(0, 2), entry.slice(2)]),
)

// The Census's word for the kind of place, at the end of its name, and the kinds that are a
// city made one with its county ("Nashville-Davidson metropolitan government").
const KIND =
  / (?:city and borough|consolidated government|metropolitan government|metro government|unified government|urban county|metro township|zona urbana|comunidad|municipality|corporation|borough|village|city|town|CDP)$/
const UNITED =
  / (?:consolidated government|metropolitan government|metro government|unified government|urban county)$/
// Names the Census writes otherwise than people say them.
const SAID: Record<string, string> = {
  'Boise City': 'Boise',
  'Urban Honolulu': 'Honolulu',
  'Butte-Silver Bow': 'Butte',
  'Islamorada, Village of Islands': 'Islamorada',
}

/**
 * "Asheville city" is "Asheville", "Macon-Bibb County" "Macon", "San Buenaventura (Ventura)"
 * "Ventura"; a county that is one government with no town in its name ("Webster County") is
 * no town.
 */
function townOf(census: string): string | null {
  const whole = census.replace(/ \(balance\)$/, '')
  let name = whole.replace(KIND, '')
  // A city one with its county goes by the city's part: "Louisville/Jefferson County",
  // "Lynchburg, Moore County".
  if (UNITED.test(whole) || / County$/.test(name)) name = name.split(/[-/,]/)[0]
  // The name in brackets is the one people use.
  name = /\(([^)]+)\)$/.exec(name)?.[1] ?? name
  return / County$/.test(name) ? null : (SAID[name] ?? name)
}

async function rows(url: string, separator: string): Promise<Record<string, string>[]> {
  const text = (await (await fetch(url)).text()).replace(/^\uFEFF/, '')
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const columns = header.split(separator)
  return lines.map((line) => {
    const cells = line.split(separator)
    return Object.fromEntries(columns.map((column, index) => [column, cells[index] ?? '']))
  })
}

async function main() {
  const names = new Map<string, string>()
  // ZIP code → place → the part's land in 2020, and its people in 2010.
  const land = new Map<string, Map<string, number>>()
  const people = new Map<string, Map<string, number>>()
  const add = (to: typeof land, zip: string, place: string, amount: number) => {
    if (!zip || !place || amount <= 0) return
    // Only a place of the ZIP code's own state: an area that crosses a state line keeps its own.
    if (STATES[place.slice(0, 2)] !== stateOfZip(zip)) return
    const parts = to.get(zip) ?? new Map<string, number>()
    parts.set(place, (parts.get(place) ?? 0) + amount)
    to.set(zip, parts)
  }

  for (const row of await rows(PLACES_2020, '|')) {
    const place = row.GEOID_PLACE_20
    if (place) names.set(place, row.NAMELSAD_PLACE_20)
    add(land, row.GEOID_ZCTA5_20, place, Number(row.AREALAND_PART))
  }
  for (const row of await rows(PEOPLE_2010, ',')) {
    // A place of 2010 that 2020 no longer has counts for nothing.
    if (names.has(row.GEOID)) add(people, row.ZCTA5, row.GEOID, Number(row.POPPT))
  }
  if (names.size < 30_000 || land.size < 25_000 || people.size < 25_000) {
    throw new Error(`Fewer places than expected: ${names.size}, ${land.size}, ${people.size}`)
  }

  const largest = (parts: Map<string, number>) =>
    [...parts].reduce((best, part) => (part[1] > best[1] ? part : best))[0]
  const towns: Record<string, string> = {}
  for (const zip of [...new Set([...land.keys(), ...people.keys()])].sort()) {
    const town = townOf(names.get(largest(people.get(zip) ?? land.get(zip)!))!)
    if (town) towns[zip] = town
  }

  writeFileSync('lib/zip-towns.json', JSON.stringify(towns) + '\n')
  console.log(`${Object.keys(towns).length} ZIP code areas with a town`)
}

main()
