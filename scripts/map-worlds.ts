// PROTOTYPE: two invented worlds to look at the map page in, beside the standard seed, which
// stays as it is (the vault's task "add a events and groups map"):
//
// - `today` mirrors production's aggregates of 2026-11-29 (numbers only; nobody in it exists):
//   333 people, of whom 100 confirmed their email address and have a ZIP code, per state as
//   production counted them; 9 in the hub, 6 of them with a ZIP code: the map's members; one
//   established local group, in DC; two national teams; the events of the repository's fixture
//   of our Luma calendar.
// - `future` is the hub some months on: 5,000 who signed up, 70 in 100 of them in the 50
//   largest metropolitan areas, 400 of them members, 40 local groups, 12 upcoming events.
//
// `npm run local -- --world today` (or `future`) fills a database of its own with one and
// starts the hub on it (scripts/local.ts). Every name, address and ZIP code assignment is made
// up; the towns and their ZIP codes are real, so that the map is.
import { mkdirSync, writeFileSync } from 'node:fs'
import { prisma } from '@/data/prisma'
import type { Hours, Prisma, Standing } from '@/generated/prisma/client'
import { NEARBY_MILES } from '@/lib/links'
import { placeName, placeOfZip, type Place } from '@/lib/map'
import { pointOfTown } from '@/lib/places'
import { INTERESTS } from '@/lib/profile'
import { communityName } from '@/lib/teams'
import centroidData from '@/lib/zip-centroids.json'
import townData from '@/lib/zip-towns.json'
import { milesApart, milesBetween, nearestZip, pointOfZip, stateOfZip, townOfZip } from '@/lib/zip'

export const WORLDS = ['today', 'future'] as const
export type WorldName = (typeof WORLDS)[number]

export const WORLD_DOMAIN = 'world.example'

export type WorldPerson = {
  email: string
  name: string
  zip: string | null
  verified: boolean
  standing: Standing
  admin?: true
}

export type WorldGroup = {
  kind: 'local_group' | 'local_community' | 'national_team'
  name: string
  slug: string
  description: string
  /** A local group's town, and the ZIP code its miles are counted from. */
  place?: string
  zip?: string
  /** By their addresses: an established group's and a national team's lead, a forming one's creator. */
  lead?: string
  creator?: string
  members: string[]
}

export type World = {
  people: WorldPerson[]
  groups: WorldGroup[]
  /** The world's Luma feed; none: the repository's fixture. */
  calendar: string | null
  /** Whom to look as: their address, and what their map shows. The first is who any page opens as. */
  cast: [email: string, shows: string][]
}

// --- Invented names, and a die that rolls the same way every time ---

function die(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// prettier-ignore
const FIRST = [
  'Ada', 'Amos', 'Anita', 'Arlo', 'Beatriz', 'Bram', 'Calla', 'Cedric', 'Chidi', 'Clara', 'Corin',
  'Dalia', 'Darius', 'Delia', 'Edmund', 'Elena', 'Emeka', 'Esme', 'Farah', 'Felipe', 'Flora',
  'Gideon', 'Greta', 'Hattie', 'Hugo', 'Imani', 'Ines', 'Ivo', 'Jalen', 'Joanna', 'Jonas', 'Kavya',
  'Keiko', 'Lars', 'Leila', 'Linus', 'Lucia', 'Mabel', 'Malik', 'Marta', 'Mateo', 'Mina', 'Nadia',
  'Nico', 'Noor', 'Odette', 'Omar', 'Otis', 'Paloma', 'Pearl', 'Quentin', 'Rafael', 'Rhea', 'Rosa',
  'Rufus', 'Sana', 'Selma', 'Silas', 'Soren', 'Talia', 'Tariq', 'Tessa', 'Tobias', 'Uma', 'Vera',
  'Vikram', 'Wanda', 'Wes', 'Willa', 'Xavier', 'Yara', 'Yusuf', 'Zelda', 'Zane', 'Agnes', 'Boris',
  'Cleo', 'Dov', 'Enid', 'Fitz',
]
// prettier-ignore
const LAST = [
  'Abara', 'Alder', 'Ashby', 'Barros', 'Bellamy', 'Birch', 'Calloway', 'Castell', 'Corwin',
  'Dalby', 'Delmar', 'Drummond', 'Eastman', 'Ellery', 'Fairbank', 'Farrow', 'Galvan', 'Garrick',
  'Hale', 'Harlow', 'Hollis', 'Ibarra', 'Ingram', 'Jarvis', 'Kessler', 'Kimura', 'Lachance',
  'Langdon', 'Lindqvist', 'Marlowe', 'Mbeki', 'Merrick', 'Nakata', 'Navarro', 'Oakes', 'Okafor',
  'Pemberton', 'Quill', 'Radley', 'Rahimi', 'Renner', 'Sandoval', 'Sato', 'Selby', 'Tamsin',
  'Thackeray', 'Underhill', 'Varga', 'Vasquez', 'Wakefield', 'Whitlock', 'Yoder', 'Zamora',
  'Abbott', 'Bexley', 'Cardoso', 'Dunmore', 'Everly', 'Fenwick', 'Gallo', 'Hadley', 'Iverson',
  'Juarez', 'Keane', 'Lowry', 'Mercer', 'Norwood', 'Ortega', 'Prentiss', 'Quinlan', 'Rowan',
  'Sheridan', 'Tolliver', 'Upton', 'Valdez', 'Winslow', 'Yates', 'Zeller', 'Ashgrove', 'Brandis',
]

/** `count` people's names and addresses, no two alike, in an order of the die's. */
function identities(count: number, roll: () => number): { name: string; email: string }[] {
  const all = FIRST.flatMap((first) => LAST.map((last) => ({ first, last })))
  for (let index = all.length - 1; index > 0; index--) {
    const other = Math.floor(roll() * (index + 1))
    ;[all[index], all[other]] = [all[other], all[index]]
  }
  if (count > all.length) throw new Error(`Only ${all.length} names`)
  return all.slice(0, count).map(({ first, last }) => ({
    name: `${first} ${last}`,
    email: `${first}.${last}@${WORLD_DOMAIN}`.toLowerCase(),
  }))
}

// --- ZIP codes: real ones, so that the map is ---

const towns: Record<string, string> = townData

/** Every ZIP code area of the map that has a town, by state and by place. */
function zipPools() {
  const [byState, byPlace] = [new Map<string, string[]>(), new Map<string, string[]>()]
  const all: string[] = []
  for (const zip of Object.keys(centroidData).sort()) {
    const [state, place] = [stateOfZip(zip), placeOfZip(zip)]
    if (!towns[zip] || !state || !place) continue
    all.push(zip)
    byState.set(state, [...(byState.get(state) ?? []), zip])
    byPlace.set(place.id, [...(byPlace.get(place.id) ?? []), zip])
  }
  return { all, byState, byPlace }
}

const pick = <T>(list: readonly T[], roll: () => number): T =>
  list[Math.floor(roll() * list.length)]

/**
 * A ZIP code of a state, as signups cluster: six in ten in the state's largest city (the town
 * with the most ZIP code areas of its own), the others anywhere in it.
 */
function zipIn(state: string, pools: ReturnType<typeof zipPools>, roll: () => number): string {
  const zips = pools.byState.get(state)
  if (!zips) throw new Error(`No ZIP codes in ${state}`)
  const sizes = new Map<string, number>()
  for (const zip of zips) sizes.set(towns[zip], (sizes.get(towns[zip]) ?? 0) + 1)
  const largest = [...sizes].reduce((best, size) => (size[1] > best[1] ? size : best))[0]
  const city = zips.filter((zip) => towns[zip] === largest)
  return pick(roll() < 0.6 ? city : zips, roll)
}

const inHub = (person: WorldPerson) => person.standing === 'trial' || person.standing === 'member'

// --- Today ---

// Production's aggregates of the morning of 2026-11-29 (/tmp/pfp-map/production-counts*.txt):
// numbers per state, nobody's row. `CONFIRMED`: who confirmed their email address and has a
// ZIP code (99 in a state; one more has a ZIP code in none). `EVERYONE`: all with a ZIP code.
// `IN_HUB`, `AT_THE_DOOR` (who had applied, or had answered the onboarding of before v2) are
// among the confirmed.
// prettier-ignore
const CONFIRMED: Record<string, number> = {
  CA: 16, NY: 15, IL: 9, MA: 5, TX: 5, NJ: 4, FL: 4, PA: 3, WA: 3, DC: 3, WI: 3, ID: 3, MD: 3,
  OH: 2, TN: 2, NC: 2, GA: 2, MI: 2, MN: 2, CO: 1, OR: 1, CT: 1, IN: 1, VA: 1, IA: 1, UT: 1,
  KY: 1, LA: 1, ME: 1, VT: 1,
}
// prettier-ignore
const EVERYONE: Record<string, number> = {
  CA: 40, NY: 106, IL: 20, MA: 13, TX: 11, NJ: 9, FL: 8, PA: 14, WA: 10, DC: 8, WI: 6, ID: 3,
  MD: 3, OH: 8, TN: 6, NC: 5, GA: 4, MI: 3, MN: 3, CO: 6, OR: 5, CT: 4, IN: 4, VA: 4, IA: 3,
  UT: 2, KY: 1, LA: 1, ME: 1, VT: 1, MO: 4, AZ: 2, KS: 2, NH: 2, OK: 2, AK: 1, AL: 1, MT: 1,
  NE: 1,
}
const IN_HUB: Record<string, number> = { NY: 1, IL: 2, MA: 1, DC: 1, MI: 1 }
// prettier-ignore
const AT_THE_DOOR: Record<string, number> = {
  NY: 8, CA: 9, IL: 7, PA: 1, MA: 3, TX: 3, WA: 1, NJ: 1, DC: 2, FL: 1, OH: 2, CO: 1, TN: 2,
  WI: 2, NC: 2, GA: 2, IN: 1, VA: 1, IA: 1, ID: 2, MD: 1, MI: 1, MN: 2, KY: 1, ME: 1,
}
/** The one Manhattan ZIP code that 64 unconfirmed signups share: the form's abuse. */
export const ABUSED_ZIP = '10027'

const address = (name: string) => `${name}@${WORLD_DOMAIN}`

/**
 * Today: 333 people. 100 count: 99 confirmed with a ZIP code in a state,
 * per state as in production, and one with a ZIP code off the map (Puerto Rico). 233 do not:
 * 230 unconfirmed, 64 of them in one Manhattan ZIP code, one with a ZIP code that is none, and
 * 3 of the hub's who have no ZIP code. 45 are in the hub: the 9 of that morning, and the 36 who
 * had answered the onboarding of before v2, whom the core team let in that day (35 in a state,
 * one in Puerto Rico). 23 applied and wait.
 */
export function todayWorld(): World {
  const roll = die(20261129)
  const pools = zipPools()
  const names = identities(333, roll)
  const next = () => names.pop()!
  const people: WorldPerson[] = []
  // Whom to look as, and the rest of the nine who were in the hub that morning.
  const cast = {
    newYork: { ...next(), email: address('new-york'), zip: '10025' },
    dc: { ...next(), email: address('dc'), zip: '20002' },
    admin: { ...next(), email: address('admin'), zip: null },
  }
  const hub: WorldPerson[] = [
    { ...cast.newYork, verified: true, standing: 'trial' },
    { ...cast.dc, verified: true, standing: 'member' },
    { ...cast.admin, verified: true, standing: 'member', admin: true },
    { ...next(), zip: '60614', verified: true, standing: 'member' },
    { ...next(), zip: '60202', verified: true, standing: 'trial' },
    { ...next(), zip: '02139', verified: true, standing: 'trial' },
    { ...next(), zip: '48104', verified: true, standing: 'trial' },
    { ...next(), zip: null, verified: true, standing: 'member' },
    { ...next(), zip: null, verified: true, standing: 'trial' },
  ]
  people.push(...hub)
  // At the door that morning: 23 of the 59 had applied, spread over the states, and still wait;
  // the other 36 had answered the onboarding of before v2, and the core team let them in that
  // day (the migration `nobody_onboarded`): trial members. The others who confirmed have
  // signed up.
  let door = 0
  for (const [state, confirmed] of Object.entries(CONFIRMED)) {
    let waiting = AT_THE_DOOR[state] ?? 0
    for (let left = confirmed - (IN_HUB[state] ?? 0); left > 0; left--) {
      const standing = waiting-- > 0 ? ((door++ * 23) % 59 < 23 ? 'applied' : 'trial') : 'signed_up'
      people.push({ ...next(), zip: zipIn(state, pools, roll), verified: true, standing })
    }
  }
  // One more of them has a ZIP code in Puerto Rico, which the map does not have.
  people.push({ ...next(), zip: '00907', verified: true, standing: 'trial' })
  for (const [state, everyone] of Object.entries(EVERYONE)) {
    let abused = state === 'NY' ? 64 : 0
    for (let left = everyone - (CONFIRMED[state] ?? 0); left > 0; left--) {
      const zip = abused-- > 0 ? ABUSED_ZIP : zipIn(state, pools, roll)
      people.push({ ...next(), zip, verified: false, standing: 'signed_up' })
    }
  }
  people.push({ ...next(), zip: '00000', verified: false, standing: 'signed_up' })

  // The one local group, established, in DC: its lead, and one of DC's two who were at the
  // door, a member since before the hub asked. Two national teams, each with its lead.
  const second = people.find(
    (one) => !hub.includes(one) && one.standing !== 'signed_up' && stateOfZip(one.zip!) === 'DC',
  )
  const groups: WorldGroup[] = [
    {
      kind: 'local_group',
      name: communityName('DC'),
      slug: 'dc',
      description:
        'We meet every other Thursday near Union Station, and we are planning the rally at the Capitol on December 9.',
      place: 'Washington, DC',
      zip: cast.dc.zip,
      lead: cast.dc.email,
      members: [cast.dc.email, ...(second ? [second.email] : [])],
    },
    {
      kind: 'national_team',
      name: 'Events team',
      slug: 'events-team',
      description: 'We plan the national days of action and help local groups run theirs.',
      lead: hub[3].email,
      members: [hub[3].email, hub[5].email],
    },
    {
      kind: 'national_team',
      name: 'Outreach team',
      slug: 'outreach-team',
      description: 'We write to the people who signed up and bring them into the hub.',
      lead: cast.admin.email,
      members: [cast.admin.email, hub[7].email],
    },
  ]
  return {
    people,
    groups,
    calendar: null,
    cast: [
      [
        cast.newYork.email,
        'a trial member in Manhattan, one of 6 members within 50 miles: no local group there, so "Create your local group"; the rally at Union Square nearby',
      ],
      [
        cast.dc.email,
        'the member in DC, who leads its local group; the rally at the Capitol nearby',
      ],
      [cast.admin.email, 'an admin without a ZIP code: "Add your ZIP code"'],
    ],
  }
}

// --- The future ---

// The 50 largest metropolitan areas, each by a ZIP code in its middle and its people in
// millions, roughly, as of 2020.
// prettier-ignore
export const METROS: [name: string, zip: string, millions: number][] = [
  ['New York', '10001', 19.5], ['Los Angeles', '90012', 12.9], ['Chicago', '60601', 9.3],
  ['Dallas', '75201', 7.9], ['Houston', '77002', 7.4], ['Washington', '20001', 6.3],
  ['Philadelphia', '19102', 6.2], ['Atlanta', '30303', 6.2], ['Miami', '33130', 6.1],
  ['Phoenix', '85004', 5.0], ['Boston', '02108', 4.9], ['Riverside', '92501', 4.7],
  ['San Francisco', '94103', 4.6], ['Detroit', '48226', 4.3], ['Seattle', '98101', 4.0],
  ['Minneapolis', '55401', 3.7], ['Tampa', '33602', 3.3], ['San Diego', '92101', 3.3],
  ['Denver', '80202', 3.0], ['Baltimore', '21201', 2.8], ['St. Louis', '63101', 2.8],
  ['Orlando', '32801', 2.8], ['Charlotte', '28202', 2.8], ['San Antonio', '78205', 2.7],
  ['Portland', '97204', 2.5], ['Austin', '78701', 2.4], ['Sacramento', '95814', 2.4],
  ['Pittsburgh', '15222', 2.4], ['Las Vegas', '89101', 2.3], ['Cincinnati', '45202', 2.3],
  ['Kansas City', '64105', 2.2], ['Columbus', '43215', 2.2], ['Indianapolis', '46204', 2.1],
  ['Cleveland', '44113', 2.1], ['Nashville', '37203', 2.1], ['San Jose', '95113', 2.0],
  ['Norfolk', '23510', 1.8], ['Jacksonville', '32202', 1.7], ['Providence', '02903', 1.7],
  ['Milwaukee', '53202', 1.6], ['Raleigh', '27601', 1.5], ['Oklahoma City', '73102', 1.5],
  ['Louisville', '40202', 1.3], ['Memphis', '38103', 1.3], ['Richmond', '23219', 1.3],
  ['Salt Lake City', '84101', 1.3], ['Buffalo', '14202', 1.2], ['Hartford', '06103', 1.2],
  ['Birmingham', '35203', 1.1], ['Rochester', '14604', 1.1],
]

/** A metropolitan area reaches this far from its middle. */
export const METRO_MILES = 25

/** The member who is far from anyone lives here: Elko, Nevada. */
export const FAR_ZIP = '89801'

/** One of the future's events: in person at a metropolitan area's middle, or online. */
type FutureEvent = { title: string; inDays: number; hour: number; metro?: string; venue?: string }

// 12 upcoming events, 8 of them in person; `hour` is in UTC.
const EVENTS: FutureEvent[] = [
  { title: 'Welcome call for new volunteers', inDays: 2, hour: 1 },
  {
    title: 'Rally for an AI treaty: Chicago',
    inDays: 4,
    hour: 18,
    metro: 'Chicago',
    venue: 'Federal Plaza',
  },
  {
    title: 'Town hall: what our representatives say',
    inDays: 6,
    hour: 23,
    metro: 'Denver',
    venue: 'Central Library',
  },
  { title: 'Workshop: meet your members of Congress', inDays: 8, hour: 1 },
  {
    title: 'March for an AI treaty: Washington',
    inDays: 11,
    hour: 17,
    metro: 'Washington',
    venue: 'Freedom Plaza',
  },
  {
    title: 'Rally for an AI treaty: Los Angeles',
    inDays: 11,
    hour: 20,
    metro: 'Los Angeles',
    venue: 'Grand Park',
  },
  { title: 'Local leads’ monthly call', inDays: 13, hour: 1 },
  {
    title: 'Movie night and discussion',
    inDays: 15,
    hour: 0,
    metro: 'Atlanta',
    venue: 'Community Center',
  },
  {
    title: 'Flyering day: Seattle',
    inDays: 17,
    hour: 19,
    metro: 'Seattle',
    venue: 'Westlake Park',
  },
  { title: 'Op-ed writing workshop', inDays: 19, hour: 1 },
  {
    title: 'Rally for an AI treaty: New York',
    inDays: 22,
    hour: 17,
    metro: 'New York',
    venue: 'Union Square Park',
  },
  {
    title: 'Vigil at the state house',
    inDays: 25,
    hour: 23,
    metro: 'Boston',
    venue: 'Boston Common',
  },
]

/** The future's Luma feed, as Luma writes one, from `now` on. */
function futureCalendar(now: Date): string {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Luma//People for a Pause//EN']
  EVENTS.forEach((event, index) => {
    const start = new Date(now.getTime() + event.inDays * 86_400_000)
    start.setUTCHours(event.hour, 0, 0, 0)
    const id = `evt-future${String(index + 1).padStart(2, '0')}`
    const metro = METROS.find(([name]) => name === event.metro)
    const point = metro && pointOfZip(metro[1])
    const town = metro && `${townOfZip(metro[1])}, ${stateOfZip(metro[1])}`
    lines.push(
      'BEGIN:VEVENT',
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(new Date(start.getTime() + 2 * 3_600_000))}`,
      `UID:${id}@events.lu.ma`,
      `SUMMARY:${event.title}`,
      `DESCRIPTION:Get up-to-date information at: https://luma.com/${id}`,
      point ? `LOCATION:${event.venue}\\, ${town}\\, USA` : `LOCATION:https://luma.com/event/${id}`,
      ...(point ? [`GEO:${point[0]};${point[1]}`] : []),
      'END:VEVENT',
    )
  })
  return [...lines, 'END:VCALENDAR'].join('\n')
}

/**
 * The future: 5,000 who signed up, 3,500 of them in the 50 largest metropolitan areas by their
 * size, the others anywhere; 400 of them members; 40 local groups in the town areas with most
 * members, the 15 largest established, 25 forming, each in its town as a group created in the
 * hub is (data/teams.ts, `createCommunity`); and three to look as, among them.
 */
export function futureWorld(now = new Date()): World {
  const roll = die(20270601)
  const pools = zipPools()
  const names = identities(5000, roll)
  const next = () => names.pop()!
  // Far from the member who is far from anyone: nobody lives within 60 miles of them.
  const far = (zip: string) => (milesBetween(zip, FAR_ZIP) ?? 0) > NEARBY_MILES + 10

  const total = METROS.reduce((sum, [, , millions]) => sum + millions, 0)
  const areas = METROS.map(([name, middle, millions]) => {
    const zips = pools.all.filter((zip) => (milesBetween(zip, middle) ?? Infinity) <= METRO_MILES)
    if (zips.length === 0) throw new Error(`No ZIP codes around ${name}`)
    return { zips, share: millions / total }
  })
  const elsewhere = pools.all.filter(far)
  const people: WorldPerson[] = []
  // All but the three to look as, who are added below.
  for (let index = 0; index < 4997; index++) {
    let zip = pick(elsewhere, roll)
    if (index < 3500) {
      // A metropolitan area by its share of the 50's people.
      let at = roll()
      const area = areas.find(({ share }) => (at -= share) < 0) ?? areas[0]
      zip = pick(area.zips, roll)
    }
    people.push({ ...next(), zip, verified: true, standing: 'signed_up' })
  }
  // 400 in the hub with the three below, three in four of them members by now; of the others,
  // some at the door.
  for (let inside = 0; inside < 397;) {
    const person = pick(people, roll)
    if (inHub(person)) continue
    person.standing = roll() < 0.75 ? 'member' : 'trial'
    inside += 1
  }
  for (const person of people) {
    if (!inHub(person) && roll() < 0.05) person.standing = 'applied'
  }

  // 40 local groups: in the town areas with most members, each led or created by one of them,
  // with up to eleven others of that town area in it. Nobody is in two. Each stands in its
  // town: at the ZIP code nearest the town's Census point, or where the Census has no place of
  // that name at its first member's.
  const byPlace = new Map<string, { place: Place; hub: WorldPerson[] }>()
  for (const person of people.filter(inHub)) {
    const place = placeOfZip(person.zip!)!
    byPlace.set(place.id, { place, hub: [...(byPlace.get(place.id)?.hub ?? []), person] })
  }
  const largest = [...byPlace.values()].sort((a, b) => b.hub.length - a.hub.length).slice(0, 40)
  const groups: WorldGroup[] = largest.map(({ place, hub }, index) => {
    const established = index < 15
    const [first, ...others] = hub
    const point = pointOfTown(place.name, place.state)
    const members = [first, ...others.slice(0, Math.min(11, Math.ceil(others.length * 0.6)))]
    return {
      kind: established ? 'local_group' : 'local_community',
      name: communityName(place.name),
      slug: `${place.id}`,
      description: `People in and around ${place.name} who want an international treaty on AI. We meet twice a month.`,
      place: placeName(place),
      zip: (point && nearestZip(point, place.state)) ?? first.zip!,
      ...(established ? { lead: first.email } : { creator: first.email }),
      members: members.map(({ email }) => email),
    }
  })

  // Whom to look as: a member in the town of the largest forming group, in no group; a member
  // far from anyone; an admin, in Chicago.
  const forming = groups.find(({ kind }) => kind === 'local_community')!
  const town = placeOfZip(forming.zip!)!
  const fromCentre = (zip: string) => milesApart(pointOfZip(zip)!, [town.lat, town.lon])
  const nearby = pools.byPlace
    .get(town.id)!
    .filter((zip) => zip !== forming.zip)
    .reduce((best, zip) => (fromCentre(zip) < fromCentre(best) ? zip : best))
  const cast = {
    nearby: { ...next(), email: address('nearby'), zip: nearby },
    far: { ...next(), email: address('far'), zip: FAR_ZIP },
    admin: { ...next(), email: address('admin'), zip: '60614' },
  }
  people.push(
    { ...cast.nearby, verified: true, standing: 'trial' },
    { ...cast.far, verified: true, standing: 'member' },
    { ...cast.admin, verified: true, standing: 'member', admin: true },
  )
  return {
    people,
    groups,
    calendar: futureCalendar(now),
    cast: [
      [
        cast.nearby.email,
        `a trial member in ${townOfZip(nearby)}, ${town.state}: ${forming.name}, forming, is nearby; in no group`,
      ],
      [
        cast.far.email,
        'a member in Elko, Nevada, the one member within 50 miles: no local group there, the nearest event far off',
      ],
      [cast.admin.email, 'an admin, in Chicago'],
    ],
  }
}

export function worldNamed(name: WorldName, now = new Date()): World {
  return name === 'today' ? todayWorld() : futureWorld(now)
}

// --- Into the database ---

const DAY = 86_400_000
const HOURS: Hours[] = ['from_1_to_2', 'from_2_to_5', 'from_5_to_10', 'over_10']

/** Where a world's Luma feed is written for the hub to read (lib/luma.ts, `LUMA_FIXTURE`). */
export const calendarFile = (name: WorldName) => `tmp/map-world-${name}.ics`

/**
 * Replaces everything in the database it is given with a world: for a database of this
 * machine alone, and of a world's own (scripts/local.ts makes one per world), never the
 * standard seed's.
 */
export async function seedWorld(name: WorldName, now = new Date()): Promise<World> {
  const { hostname, pathname } = new URL(process.env.DATABASE_URL ?? '')
  if ((hostname !== 'localhost' && hostname !== '127.0.0.1') || !pathname.endsWith(`_${name}`)) {
    throw new Error(`The world ${name} is for a local database named …_${name} alone.`)
  }
  const world = worldNamed(name, now)
  const roll = die(7)
  await prisma.request.deleteMany()
  await prisma.directLink.deleteMany()
  await prisma.group.deleteMany()
  await prisma.user.deleteMany()

  const interests = Object.keys(INTERESTS)
  const rows = world.people.map((person, index): Prisma.UserCreateManyInput => {
    const inside = inHub(person)
    return {
      email: person.email,
      name: person.name,
      emailVerified: person.verified,
      zip: person.zip,
      state: person.zip ? stateOfZip(person.zip) : null,
      source: 'world',
      standing: person.standing,
      isAdmin: person.admin ?? false,
      createdAt: new Date(now.getTime() - (index % 20) * DAY),
      ...(inside && {
        acceptedAt: new Date(now.getTime() - Math.floor(roll() * 60) * DAY),
        about: 'I signed up after reading about the AI treaty, and I want to help where I live.',
        whyAiRisk: 'The people building it say it could go very badly. I believe them.',
        experience: 'None before this.',
        interests: [pick(interests, roll), pick(interests, roll)].filter(
          (interest, at, both) => both.indexOf(interest) === at,
        ),
        hours: pick(HOURS, roll),
        lastActiveOn: new Date(now.getTime() - Math.floor(roll() * 12) * DAY),
      }),
    }
  })
  for (let from = 0; from < rows.length; from += 1000) {
    await prisma.user.createMany({ data: rows.slice(from, from + 1000) })
  }
  const users = await prisma.user.findMany({ select: { id: true, email: true, standing: true } })
  const idOf = new Map(users.map(({ id, email }) => [email, id]))
  // Whoever has applied has an application that waits (CLAUDE.md, The data, 6).
  await prisma.request.createMany({
    data: users
      .filter(({ standing }) => standing === 'applied')
      .map(({ id }) => ({ kind: 'hub' as const, userId: id, senderId: id })),
  })
  for (const group of world.groups) {
    await prisma.group.create({
      data: {
        kind: group.kind,
        name: group.name,
        slug: group.slug,
        byApplication: group.kind === 'national_team',
        description: group.description,
        place: group.place ?? '',
        zip: group.zip,
        leadId: group.lead && idOf.get(group.lead),
        creatorId: group.creator && idOf.get(group.creator),
        memberships: {
          create: group.members.map((email) => ({ userId: idOf.get(email)!, status: 'member' })),
        },
      },
    })
  }
  if (world.calendar) {
    mkdirSync('tmp', { recursive: true })
    writeFileSync(calendarFile(name), world.calendar)
  }
  return world
}
