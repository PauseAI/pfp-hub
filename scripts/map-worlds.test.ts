import { describe, expect, it } from 'vitest'
import { parseCalendar, upcoming } from '@/lib/luma'
import { isState, placeById, placeOfZip } from '@/lib/map'
import { pointOfTown } from '@/lib/places'
import { milesBetween, nearestZip, pointOfZip, stateOfZip } from '@/lib/zip'
import {
  ABUSED_ZIP,
  FAR_ZIP,
  futureWorld,
  METRO_MILES,
  METROS,
  todayWorld,
  WORLD_DOMAIN,
  type World,
  type WorldPerson,
} from './map-worlds'

// PROTOTYPE: the two invented worlds the map page is looked at in have the numbers they were
// asked for, the same on every run.

const inHub = ({ standing }: WorldPerson) => standing === 'trial' || standing === 'member'
/** Who signed up, as the map counts: a ZIP code in a state, and a confirmed address or a place in the hub. */
const counts = (person: WorldPerson) =>
  person.zip !== null && placeOfZip(person.zip) !== null && (person.verified || inHub(person))
const byState = (people: WorldPerson[]) => {
  const states: Record<string, number> = {}
  for (const { zip } of people) {
    const state = zip ? (stateOfZip(zip) ?? 'none') : 'no ZIP code'
    states[state] = (states[state] ?? 0) + 1
  }
  return states
}

function invented(world: World) {
  const addresses = world.people.map(({ email }) => email)
  expect(new Set(addresses).size).toBe(addresses.length)
  expect(addresses.every((email) => email.endsWith(`@${WORLD_DOMAIN}`))).toBe(true)
  const known = new Set(addresses)
  for (const group of world.groups) {
    for (const email of [...group.members, group.lead, group.creator]) {
      if (email) expect(known.has(email), email).toBe(true)
    }
  }
  for (const [email] of world.cast) expect(known.has(email), email).toBe(true)
}

// The town areas of today's 41 members with a ZIP code in a state: the dots of its map.
const TODAYS_DOTS = [
  'ann-arbor-mi',
  'atlanta-ga',
  'boise-id',
  'boston-ma',
  'carbondale-il',
  'charlotte-nc',
  'chicago-il',
  'columbia-md',
  'columbus-in',
  'columbus-oh',
  'evanston-il',
  'fort-dodge-ia',
  'hazard-ky',
  'houston-tx',
  'janesville-wi',
  'knoxville-tn',
  'los-angeles-ca',
  'minneapolis-mn',
  'new-york-ny',
  'newark-nj',
  'philadelphia-pa',
  'seattle-wa',
  'visalia-ca',
  'washington-dc',
  'watertown-ny',
]

describe('the world "today"', () => {
  const world = todayWorld()
  const { people } = world

  it('has 333 people, 100 of whom confirmed their address and have a ZIP code', () => {
    expect(people).toHaveLength(333)
    expect(people.filter(({ verified, zip }) => verified && zip)).toHaveLength(100)
    // 99 of them in a state, per state as production counted them; one in Puerto Rico.
    const counted = people.filter(counts)
    expect(counted).toHaveLength(99)
    const states = byState(counted)
    expect(Object.keys(states)).toHaveLength(30)
    expect(states).toMatchObject({ CA: 16, NY: 15, IL: 9, MA: 5, TX: 5, DC: 3, MI: 2, VT: 1 })
    expect(Object.keys(states).every(isState)).toBe(true)
    invented(world)
  })

  it('has 233 who do not count, 64 of them unconfirmed in one Manhattan ZIP code', () => {
    const others = people.filter((person) => !(person.verified && person.zip))
    expect(others).toHaveLength(233)
    const abused = people.filter(({ zip }) => zip === ABUSED_ZIP)
    expect(abused).toHaveLength(64)
    expect(abused.some(({ verified }) => verified)).toBe(false)
    expect(placeOfZip(ABUSED_ZIP)?.id).toBe('new-york-ny')
    // Everyone with a ZIP code, per state, as production: New York's 106.
    expect(byState(people)).toMatchObject({ NY: 106, CA: 40, IL: 20, PA: 14, NE: 1 })
  })

  it('has 45 in the hub, the map’s members: 41 with a ZIP code in a state, in 21 states and DC and 25 town areas; 3 without one, one of those an admin; 1 in Puerto Rico', () => {
    const hub = people.filter(inHub)
    expect(hub).toHaveLength(45)
    // prettier-ignore
    expect(byState(hub)).toEqual({
      NY: 6, IL: 7, CA: 5, MA: 2, DC: 2, TX: 2, NC: 2, MN: 2, MI: 1, NJ: 1, PA: 1, WA: 1, WI: 1,
      ID: 1, MD: 1, OH: 1, TN: 1, GA: 1, IN: 1, IA: 1, KY: 1, PR: 1, 'no ZIP code': 3,
    })
    // The map's dots: a town area each.
    const towns = hub.flatMap(({ zip }) => (zip && placeOfZip(zip) ? [placeOfZip(zip)!.id] : []))
    expect(towns).toHaveLength(41)
    expect([...new Set(towns)].sort()).toEqual(TODAYS_DOTS)
    expect(hub.every(({ verified }) => verified)).toBe(true)
    expect(people.filter(({ admin }) => admin)).toMatchObject([{ zip: null, standing: 'member' }])
  })

  it('has 23 who applied and wait, all confirmed; the 36 who had answered the onboarding are trial members', () => {
    const at = (standing: string) => people.filter((person) => person.standing === standing)
    expect(at('applied')).toHaveLength(23)
    expect(at('applied').every(({ verified }) => verified)).toBe(true)
    expect(at('trial')).toHaveLength(5 + 36)
    expect(at('member')).toHaveLength(4)
  })

  it('has one established local group, in DC, two national teams, and the calendar’s fixture', () => {
    expect(world.groups.map(({ kind }) => kind)).toEqual([
      'local_group',
      'national_team',
      'national_team',
    ])
    const [group] = world.groups
    expect(group).toMatchObject({ name: 'DC for a Pause', place: 'Washington, DC' })
    expect(stateOfZip(group.zip!)).toBe('DC')
    expect(group.members).toHaveLength(2)
    expect(
      world.groups.every(({ lead }) => lead && people.find(({ email }) => email === lead)),
    ).toBe(true)
    expect(world.calendar).toBeNull()
  })

  it('has its three to look as', () => {
    const person = (index: number) => people.find(({ email }) => email === world.cast[index][0])!
    // In Manhattan: no local group within 50 miles (the one is in DC), and 5 other members.
    expect(person(0)).toMatchObject({ zip: '10025', standing: 'trial' })
    expect(milesBetween('10025', world.groups[0].zip!)).toBeGreaterThan(200)
    const near = people.filter(
      (one) => inHub(one) && one.zip && (milesBetween('10025', one.zip) ?? Infinity) <= 50,
    )
    expect(near).toHaveLength(6)
    expect(near).toContain(person(0))
    // The member in DC leads the group.
    expect(world.groups[0].lead).toBe(person(1).email)
    expect(person(2)).toMatchObject({ zip: null, admin: true })
  })

  it('is the same on every run', () => {
    expect(todayWorld()).toEqual(world)
  })
})

describe('the world "future"', () => {
  const now = new Date('2027-06-01T12:00:00Z')
  const world = futureWorld(now)
  const { people, groups } = world

  it('has 5,000 who signed up, 70 in 100 of them in the 50 largest metropolitan areas', () => {
    expect(people).toHaveLength(5000)
    expect(people.filter(counts)).toHaveLength(5000)
    expect(METROS).toHaveLength(50)
    const middles = METROS.map(([, zip]) => pointOfZip(zip)!)
    expect(middles.every(Boolean)).toBe(true)
    const inMetro = people.filter(({ zip }) =>
      METROS.some(([, middle]) => (milesBetween(zip!, middle) ?? Infinity) <= METRO_MILES),
    )
    expect(inMetro.length / people.length).toBeGreaterThanOrEqual(0.7)
    expect(inMetro.length / people.length).toBeLessThan(0.8)
    invented(world)
  })

  it('has 400 members', () => {
    expect(people.filter(inHub)).toHaveLength(400)
    expect(people.filter(inHub).every(counts)).toBe(true)
    expect(people.filter(({ admin }) => admin)).toHaveLength(1)
  })

  it('has 40 local groups, 15 established and 25 forming, of members, nobody in two, each in its town', () => {
    expect(groups).toHaveLength(40)
    expect(groups.filter(({ kind }) => kind === 'local_group')).toHaveLength(15)
    expect(groups.filter(({ kind }) => kind === 'local_community')).toHaveLength(25)
    expect(new Set(groups.map(({ slug }) => slug)).size).toBe(40)
    const hub = new Set(people.filter(inHub).map(({ email }) => email))
    const members = groups.flatMap((group) => group.members)
    expect(new Set(members).size).toBe(members.length)
    expect(members.every((email) => hub.has(email))).toBe(true)
    for (const group of groups) {
      const head = group.kind === 'local_group' ? group.lead : group.creator
      expect(group.members[0]).toBe(head)
      expect(group.name).toMatch(/ for a Pause$/)
      // In its town, as a group created in the hub: at the ZIP code nearest the town's Census
      // point, which lies in the town's own area, where the map draws it.
      const place = placeById(group.slug)!
      expect(group.place).toBe(`${place.name}, ${place.state}`)
      expect(group.name).toBe(`${place.name} for a Pause`)
      const point = pointOfTown(place.name, place.state)
      if (point) expect(group.zip, group.slug).toBe(nearestZip(point, place.state))
      expect(placeOfZip(group.zip!)!.id, group.slug).toBe(place.id)
    }
    // All but a few are towns the Census knows.
    const known = groups.filter(({ place }) =>
      pointOfTown(...(place!.split(', ') as [string, string])),
    )
    expect(known.length).toBeGreaterThanOrEqual(36)
  })

  it('has 12 upcoming events, 8 of them in person', () => {
    const events = upcoming(parseCalendar(world.calendar!), now)
    expect(events).toHaveLength(12)
    expect(events.filter(({ venue }) => venue)).toHaveLength(8)
    expect(new Set(events.map(({ id }) => id)).size).toBe(12)
  })

  it('has its three to look as: near a forming group, far from anyone, an admin', () => {
    const person = (index: number) => people.find(({ email }) => email === world.cast[index][0])!
    const [nearby, far, admin] = [person(0), person(1), person(2)]
    const inGroup = (email: string) => groups.some(({ members }) => members.includes(email))
    // A forming group's place is their own, and they are in no group.
    const forming = groups.filter(({ kind }) => kind === 'local_community')
    expect(forming.some(({ zip }) => placeOfZip(zip!)!.id === placeOfZip(nearby.zip!)!.id)).toBe(
      true,
    )
    expect(inGroup(nearby.email)).toBe(false)
    // Far from anyone: nobody else lives within 50 miles, and no group's town area is there.
    expect(far.zip).toBe(FAR_ZIP)
    expect(people.filter(({ zip }) => milesBetween(FAR_ZIP, zip!)! <= 50)).toEqual([far])
    const [lat, lon] = pointOfZip(FAR_ZIP)!
    const centre = (zip: string) => [placeOfZip(zip)!.lat, placeOfZip(zip)!.lon]
    const miles = ([a, b]: number[]) => Math.hypot((a - lat) * 69, (b - lon) * 69 * 0.76)
    expect(groups.filter(({ zip }) => miles(centre(zip!)) <= 60)).toEqual([])
    expect(admin).toMatchObject({ admin: true, standing: 'member' })
    expect([nearby, far, admin].every(inHub)).toBe(true)
  })

  it('is the same on every run', () => {
    expect(futureWorld(now)).toEqual(world)
  })
})
