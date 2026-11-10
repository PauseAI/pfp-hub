// `npm run generate-zip-states`: rewrites lib/zip3-states.json from the Census Bureau's 2020
// ZCTA-to-county relationship file. A ZIP's first three digits name its postal region, which
// lies in one state; `zips` lists the few ZIP codes that lie wholly in another state than the
// rest of their region. Rerun only if the Census data or this rule changes.
import { writeFileSync } from 'node:fs'

const SOURCE =
  'https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt'

// State FIPS codes, the first two digits of a county's GEOID.
// prettier-ignore
const FIPS: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT',
  '10': 'DE', '11': 'DC', '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL',
  '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME', '24': 'MD',
  '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE',
  '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD',
  '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV',
  '55': 'WI', '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR', '78': 'VI',
}

const largest = (counts: Map<string, number>) => [...counts].sort((a, b) => b[1] - a[1])[0][0]

async function main() {
  const text = await (await fetch(SOURCE)).text()

  // ZIP code tabulation area -> state -> area of the part of it that lies in that state.
  const areas = new Map<string, Map<string, number>>()
  for (const line of text.split('\n').slice(1)) {
    const columns = line.split('|')
    const zip = columns[1]
    const state = FIPS[columns[9]?.slice(0, 2)]
    if (!zip || !state) continue
    const byState = areas.get(zip) ?? new Map<string, number>()
    byState.set(state, (byState.get(state) ?? 0) + Number(columns[16]) + Number(columns[17]))
    areas.set(zip, byState)
  }

  // Each region goes to the state most of its ZIP codes lie in.
  const votes = new Map<string, Map<string, number>>()
  for (const [zip, byState] of areas) {
    const region = votes.get(zip.slice(0, 3)) ?? new Map<string, number>()
    const state = largest(byState)
    region.set(state, (region.get(state) ?? 0) + 1)
    votes.set(zip.slice(0, 3), region)
  }
  const prefixes = Object.fromEntries([...votes].sort().map(([prefix, v]) => [prefix, largest(v)]))

  // A ZIP that straddles a state line keeps its region's state, as in its postal address.
  const zips = Object.fromEntries(
    [...areas]
      .filter(([zip, byState]) => byState.size === 1 && !byState.has(prefixes[zip.slice(0, 3)]))
      .sort()
      .map(([zip, byState]) => [zip, largest(byState)]),
  )

  writeFileSync('lib/zip3-states.json', JSON.stringify({ prefixes, zips }) + '\n')
  console.log(`${Object.keys(prefixes).length} regions, ${Object.keys(zips).length} exceptions`)
}

main()
