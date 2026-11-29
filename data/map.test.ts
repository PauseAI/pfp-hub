import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { placeById, ringOf, spotOfZip, US_VIEW, viewOf, districtsOf } from '@/lib/map'
import { milesBetween } from '@/lib/zip'
import { getMap, type AreaPanel, type MapData, type PointPanel } from './map'
import type { Person } from './people'

// Rule 53 of data/rules.ts, and what else the map shows (the vault's task "add a events and
// groups map", merged spec 1 to 5), on a small world around Asheville (28801), with one person
// each in New York and Chicago, and the events of the calendar's fixture as of 2026-11-29: a
// rally in New York, one in Washington, a workshop online.

const NOW = new Date('2026-11-29T12:00:00Z')
const RALLY = 'evt-7bHePD5a0jGCxex'
const CAPITOL = 'evt-jWZWY9w5JPHRVBe'

let viewer: Person, near: Person, inNewYork: Person, noZip: Person
let outside: Person, unconfirmed: Person
let forming: { id: string; slug: string }

beforeEach(async () => {
  // In the hub: the viewer and three others with a ZIP code, one of whom never confirmed their
  // address, and one without a ZIP code.
  viewer = await createPerson({
    name: 'Vera Viewer',
    zip: '28801',
    state: 'NC',
    emailVerified: true,
  })
  near = await createPerson({
    name: 'Nell Near',
    zip: '28806',
    state: 'NC',
    standing: 'trial',
    emailVerified: true,
  })
  inNewYork = await createPerson({
    name: 'Nat York',
    zip: '10025',
    state: 'NY',
    emailVerified: true,
  })
  await createPerson({ name: 'Cy Cago', zip: '60614', state: 'IL', standing: 'trial' })
  noZip = await createPerson({ name: 'Zed Nozip', emailVerified: true })
  // Outside it: someone who confirmed their address, in Asheville; someone who did not; and
  // someone in Puerto Rico, which the map does not have.
  outside = await createPerson({
    name: 'Olga Outside',
    zip: '28804',
    state: 'NC',
    standing: 'signed_up',
    emailVerified: true,
  })
  unconfirmed = await createPerson({
    name: 'Una Unconfirmed',
    zip: '28803',
    state: 'NC',
    standing: 'signed_up',
  })
  await createPerson({ zip: '00907', state: 'PR', standing: 'applied', emailVerified: true })
  // A forming group in Asheville, placed at its creator's ZIP code; a hidden one; one without a
  // ZIP code; and a national team.
  forming = await createGroup({
    kind: 'local_community',
    byApplication: false,
    name: 'Asheville for a Pause',
    slug: 'asheville',
    place: 'Asheville, NC',
    zip: '28806',
    creatorId: near.id,
    description: 'We meet on Tuesdays.\n\nMore below.',
  })
  await createMembership(near.id, forming.id, 'member')
  await createGroup({
    kind: 'local_group',
    byApplication: false,
    slug: 'hidden-group',
    zip: '28801',
    hidden: true,
  })
  await createGroup({ kind: 'local_community', byApplication: false, slug: 'nowhere' })
  await createGroup({ kind: 'national_team', slug: 'comms', zip: '28801' })
})

const us = async (person = viewer) => (await getMap(person, { kind: 'us' }, NOW))!
const area = (map: MapData) => map.panel as AreaPanel
const point = (map: MapData) => map.panel as PointPanel
const names = (people: { name: string }[]) => people.map(({ name }) => name)

describe('rule 53: anyone in the hub reads how many signed up, and how many are in the hub', () => {
  it('counts whoever has a ZIP code in a state and confirmed their address, or is in the hub', async () => {
    const map = await us()
    // The viewer, Nell, Nat, Cy (in the hub, unconfirmed) and Olga (confirmed, outside): not
    // who did not confirm, who has no ZIP code, or who lives in a territory.
    expect(map.us).toEqual({ signedUp: 5, inHub: 4, groups: 1 })
    const state = (code: string) => map.states.find((row) => row.code === code)!
    expect(state('NC')).toMatchObject({ name: 'North Carolina', signedUp: 3, inHub: 2, groups: 1 })
    expect(state('NY')).toMatchObject({ signedUp: 1, inHub: 1, groups: 0, path: '/map/ny' })
    expect(state('IL')).toMatchObject({ signedUp: 1, inHub: 1 })
    expect(state('CA')).toMatchObject({ signedUp: 0, inHub: 0 })
    // Every number counts people with a ZIP code, so the US's are the sum of the states'.
    expect(map.states).toHaveLength(51)
    expect(map.states.reduce((sum, row) => sum + row.signedUp, 0)).toBe(map.us.signedUp)
    expect(map.states.reduce((sum, row) => sum + row.inHub, 0)).toBe(map.us.inHub)
  })

  it('counts per place, as a dot at its fixed centre, and per district', async () => {
    const map = await us()
    const asheville = placeById('asheville-nc')!
    expect(map.dots).toHaveLength(3)
    expect(map.dots.find(({ id }) => id === 'asheville-nc')).toEqual({
      id: 'asheville-nc',
      name: 'Asheville',
      state: 'NC',
      x: asheville.x,
      y: asheville.y,
      path: '/map/places/asheville-nc',
      signedUp: 3,
      inHub: 2,
    })
    expect(map.largest).toBe(3)
    const inState = (await getMap(viewer, { kind: 'state', state: 'NC' }, NOW))!
    expect(inState.state).toBe('NC')
    expect(inState.districts).toHaveLength(14)
    expect(inState.districts!.find(({ code }) => code === 'NC-11')).toMatchObject({
      name: 'NC-11',
      path: '/map/nc-11',
      signedUp: 3,
      inHub: 2,
      groups: 1,
    })
    expect(inState.districts!.reduce((sum, row) => sum + row.signedUp, 0)).toBe(3)
  })

  it('gives the same numbers to a trial member and an admin, and nothing to whoever is outside', async () => {
    const admin = await createPerson({ isAdmin: true })
    expect((await us(near)).us).toEqual((await us()).us)
    expect((await us(admin)).us).toEqual((await us()).us)
    for (const standing of ['signed_up', 'onboarded', 'invited', 'applied'] as const) {
      const outsider = await createPerson({ standing, isAdmin: true, zip: '28801' })
      for (const selection of [
        { kind: 'us' },
        { kind: 'you' },
        { kind: 'state', state: 'NC' },
      ] as const) {
        expect(await getMap(outsider, selection, NOW)).toBeNull()
      }
    }
  })

  it('never says who, and never a ZIP code: whoever is outside the hub is a number alone', async () => {
    const selections = [
      { kind: 'us' },
      { kind: 'state', state: 'NC' },
      { kind: 'district', district: 'NC-11' },
      { kind: 'you' },
      { kind: 'place', id: 'asheville-nc' },
      { kind: 'group', slug: 'asheville' },
      { kind: 'event', id: RALLY },
    ] as const
    for (const selection of selections) {
      const map = await getMap(viewer, selection, NOW)
      expect(map, selection.kind).not.toBeNull()
      const all = JSON.stringify(map)
      for (const name of ['Olga', 'Una']) expect(all, selection.kind).not.toContain(name)
      // Nobody's ZIP code, the viewer's own and the group's (its creator's) included.
      for (const zip of ['28801', '28806', '28804', '28803', '10025', '60614']) {
        expect(all, `${selection.kind} ${zip}`).not.toContain(zip)
      }
      expect(all).not.toContain(viewer.email)
      expect(all).not.toContain(outside.id)
      expect(all).not.toContain(unconfirmed.id)
    }
  })
})

describe('the people of the map', () => {
  it('lists whoever is in the hub, as People does, nearest the viewer first', async () => {
    const people = area(await us()).people
    expect(names(people)).toEqual(['Nell Near', 'Cy Cago', 'Nat York', 'Zed Nozip'])
    expect(people[0]).toEqual({
      id: near.id,
      name: 'Nell Near',
      standing: 'trial',
      isAdmin: false,
      leads: null,
      town: 'Asheville, NC',
      // Whole miles from the viewer's own ZIP code, as on People.
      miles: milesBetween('28801', '28806'),
    })
    expect(people[3].miles).toBeNull()
    expect(people.map(({ id }) => id)).not.toContain(viewer.id)
  })

  it('lists those who live in a state, or in a district', async () => {
    const inState = async (state: string) =>
      names(area((await getMap(viewer, { kind: 'state', state }, NOW))!).people)
    expect(await inState('NC')).toEqual(['Nell Near'])
    expect(await inState('NY')).toEqual(['Nat York'])
    expect(await inState('CA')).toEqual([])
    const inDistrict = async (district: string) =>
      names(area((await getMap(viewer, { kind: 'district', district }, NOW))!).people)
    expect(await inDistrict('NC-11')).toEqual(['Nell Near'])
    expect(await inDistrict('NC-1')).toEqual([])
  })

  it('rounds their miles from any point but the viewer’s own to steps of 5', async () => {
    const from = async (selection: Parameters<typeof getMap>[1], person = viewer) =>
      point((await getMap(person, selection, NOW))!).people
    // From a place, a group, an event: nobody's miles tell their ZIP code.
    const ofPlace = await from({ kind: 'place', id: 'asheville-nc' })
    expect(ofPlace.map(({ name, miles }) => [name, miles])).toEqual([
      ['Nell Near', 5],
      ['Cy Cago', 515],
      ['Nat York', 590],
    ])
    expect((await from({ kind: 'group', slug: 'asheville' }))[0].miles).toBe(5)
    expect((await from({ kind: 'event', id: RALLY }, near))[0]).toMatchObject({
      name: 'Nat York',
      miles: 5,
    })
    // From the viewer's own ZIP code they are whole miles; whoever has no ZIP code is not there.
    const ofOwn = await from({ kind: 'you' })
    expect(ofOwn[0]).toMatchObject({ name: 'Nell Near', miles: milesBetween('28801', '28806') })
    expect(names(ofOwn)).not.toContain('Zed Nozip')
  })
})

describe('near you', () => {
  it('sums the places whose centre lies within 50 miles of the viewer’s own ZIP code', async () => {
    const { you, canCreate } = await us()
    expect(you).toMatchObject({
      town: 'Asheville, NC',
      near: { signedUp: 3, inHub: 2 },
      path: '/map/you',
    })
    expect(you!.spot).toEqual(spotOfZip('28801'))
    expect(you!.ring).toEqual(ringOf(spotOfZip('28801')!))
    // The nearest local group within 50 miles, with its way in: Join.
    expect(you!.group).toMatchObject({ slug: 'asheville', way: 'join', role: null })
    expect(canCreate).toBe(true)
    // In New York nobody else is near, and no group.
    const far = await us(inNewYork)
    expect(far.you).toMatchObject({
      town: 'New York, NY',
      near: { signedUp: 1, inHub: 1 },
      group: null,
    })
  })

  it('never says which district is theirs', async () => {
    const map = await us()
    expect(Object.keys(map.you!).sort()).toEqual(['group', 'near', 'path', 'ring', 'spot', 'town'])
    const own = (await getMap(viewer, { kind: 'you' }, NOW))!
    expect(own.crumbs).toEqual([{ name: 'United States', path: '/map' }])
    expect(own.state).toBeNull()
    expect(JSON.stringify([own.you, own.panel.name, own.crumbs])).not.toContain('NC-11')
  })

  it('has nothing of whoever has no ZIP code on the map: the page asks for one', async () => {
    expect((await us(noZip)).you).toBeNull()
    expect(await getMap(noZip, { kind: 'you' }, NOW)).toBeNull()
    // Everything else is theirs all the same, without miles.
    const people = area(await us(noZip)).people
    expect(people.every(({ miles }) => miles === null)).toBe(true)
    expect(people).toHaveLength(4)
    const abroad = await createPerson({ zip: '00907', state: 'PR' })
    expect((await us(abroad)).you).toBeNull()
  })

  it('says whether "Create your local group" is theirs: not of whoever is in one', async () => {
    expect((await us(near)).canCreate).toBe(false)
    expect((await us(near)).you!.group).toMatchObject({
      slug: 'asheville',
      way: null,
      role: 'member',
    })
  })
})

describe('the local groups of the map', () => {
  it('stand at their place’s centre, never at their ZIP code', async () => {
    const map = await us()
    const asheville = placeById('asheville-nc')!
    expect(map.groups).toHaveLength(1)
    expect(map.groups[0]).toMatchObject({
      slug: 'asheville',
      name: 'Asheville for a Pause',
      kind: 'local_community',
      place: 'Asheville, NC',
      size: 1,
      line: 'We meet on Tuesdays.',
      state: 'NC',
      x: asheville.x,
      y: asheville.y,
      path: '/map/groups/asheville',
    })
    // Its miles are from its place's centre too, not from its creator's ZIP code.
    const centre = [asheville.lat, asheville.lon]
    const own = spotOfZip('28801')!
    expect(map.groups[0].miles).toBeCloseTo(
      Math.hypot((centre[0] - own.lat) * 69.09, (centre[1] - own.lon) * 69.09 * Math.cos(0.62)),
      0,
    )
    expect(map.groups[0].miles).not.toBeCloseTo(milesBetween('28801', '28806')!, 3)
  })

  it('are those the viewer may see that have a place: no hidden one, an admin’s neither', async () => {
    const admin = await createPerson({ isAdmin: true, zip: '28801' })
    for (const person of [viewer, admin]) {
      const map = await us(person)
      expect(map.groups.map(({ slug }) => slug)).toEqual(['asheville'])
      expect(area(map).groups.map(({ slug }) => slug)).toEqual(['asheville'])
      for (const slug of ['hidden-group', 'nowhere', 'comms', 'no-such-group']) {
        expect(await getMap(person, { kind: 'group', slug }, NOW), slug).toBeNull()
      }
    }
  })

  it('are listed in their state and district, and around a point within 50 miles', async () => {
    const groups = async (selection: Parameters<typeof getMap>[1]) =>
      (await getMap(viewer, selection, NOW))!.panel.groups.map(({ slug }) => slug)
    expect(await groups({ kind: 'state', state: 'NC' })).toEqual(['asheville'])
    expect(await groups({ kind: 'state', state: 'NY' })).toEqual([])
    expect(await groups({ kind: 'district', district: 'NC-11' })).toEqual(['asheville'])
    expect(await groups({ kind: 'place', id: 'asheville-nc' })).toEqual(['asheville'])
    expect(await groups({ kind: 'place', id: 'new-york-ny' })).toEqual([])
    expect(await groups({ kind: 'you' })).toEqual(['asheville'])
  })

  it('have a view of their own: the group’s card, and what is within 50 miles of it', async () => {
    const map = (await getMap(viewer, { kind: 'group', slug: 'asheville' }, NOW))!
    const panel = point(map)
    expect(panel).toMatchObject({
      of: 'group',
      name: 'Asheville for a Pause',
      near: { signedUp: 3, inHub: 2 },
    })
    expect(panel.group).toMatchObject({ slug: 'asheville', way: 'join', size: 1 })
    // The group itself is its card, not one of the groups around it.
    expect(panel.groups).toEqual([])
    expect(map.crumbs.map(({ name }) => name)).toEqual(['United States', 'North Carolina'])
    const asheville = placeById('asheville-nc')!
    expect(panel.ring).toEqual(ringOf(asheville))
    expect(map.view).toEqual(viewOf(ringOf(asheville).box, 0.1))
  })
})

describe('the events of the map', () => {
  it('are the upcoming ones: in person at their venue, with their day there', async () => {
    const map = await us(inNewYork)
    expect(map.events.map(({ id }) => id)).toEqual([RALLY, CAPITOL])
    expect(map.events[0]).toMatchObject({
      title: 'Rally to ban RSI - New York',
      day: 'Sat, Dec 5',
      time: '12:00 PM EST',
      url: 'https://luma.com/glxgrkzb',
      online: false,
      venue: 'Union Square Park, 201 Park Ave S, New York, NY 10003',
      state: 'NY',
      x: 869.85,
      y: 215.17,
      path: `/map/events/${RALLY}`,
    })
    // 4 miles from the Upper West Side.
    expect(map.events[0].miles).toBeGreaterThan(3)
    expect(map.events[0].miles).toBeLessThan(6)
  })

  it('lists the online ones for the US alone, without a place', async () => {
    const all = area(await us()).events
    expect(all.map(({ online }) => online)).toEqual([true, false, false])
    expect(all[0]).toMatchObject({
      title: 'December Workshop: Meet your members of Congress!',
      // Online: by Eastern time.
      day: 'Thu, Dec 3',
      time: '8:00 PM EST',
      venue: null,
      state: null,
      x: null,
      miles: null,
      path: null,
    })
    const inState = async (state: string) =>
      area((await getMap(viewer, { kind: 'state', state }, NOW))!).events.map(({ id }) => id)
    expect(await inState('NY')).toEqual([RALLY])
    expect(await inState('DC')).toEqual([CAPITOL])
    expect(await inState('NC')).toEqual([])
  })

  it('have a view of their own while they are ahead; around a point, those within 50 miles, else the nearest', async () => {
    const map = (await getMap(inNewYork, { kind: 'event', id: RALLY }, NOW))!
    const panel = point(map)
    expect(panel).toMatchObject({ of: 'event', name: 'Rally to ban RSI - New York' })
    expect(panel.event).toMatchObject({ id: RALLY, day: 'Sat, Dec 5' })
    expect(map.crumbs.map(({ name }) => name)).toEqual(['United States', 'New York'])
    // No other event within 50 miles: the nearest one, 200 miles off.
    expect(panel.events).toEqual([])
    expect(panel.nearestEvent).toMatchObject({ id: CAPITOL })
    expect(panel.nearestEvent!.miles).toBeGreaterThan(190)
    // Around New York, the rally is within 50 miles.
    const around = point((await getMap(inNewYork, { kind: 'place', id: 'new-york-ny' }, NOW))!)
    expect(around.events.map(({ id }) => id)).toEqual([RALLY])
    expect(around.nearestEvent).toBeNull()
    // An online event, one that is over and one there never was have none.
    for (const id of ['evt-PfLeA15ioPkoBdl', 'evt-CKTXf2u1oB1GJxl', 'evt-nope']) {
      expect(await getMap(viewer, { kind: 'event', id }, NOW), id).toBeNull()
    }
    const after = new Date('2026-12-06T00:00:00Z')
    expect(await getMap(viewer, { kind: 'event', id: RALLY }, after)).toBeNull()
  })
})

describe('the view and the panel of a selection', () => {
  it('is the whole US, with its states by count', async () => {
    const map = await us()
    expect(map.view).toEqual(US_VIEW)
    expect(map.crumbs).toEqual([])
    expect(map.state).toBeNull()
    expect(map.districts).toBeNull()
    const panel = area(map)
    expect(panel).toMatchObject({ kind: 'area', name: 'United States', counts: map.us })
    expect(panel.below!.title).toBe('States')
    expect(panel.below!.rows.slice(0, 3).map(({ code }) => code)).toEqual(['NC', 'IL', 'NY'])
    expect(panel.below!.rows).toHaveLength(51)
  })

  it('is a state, with its districts by count, and a district, with none below it', async () => {
    const shapes = await districtsOf('NC')
    const state = (await getMap(viewer, { kind: 'state', state: 'NC' }, NOW))!
    expect(state.view).toEqual(viewOf(shapes.box))
    expect(state.crumbs).toEqual([{ name: 'United States', path: '/map' }])
    expect(area(state)).toMatchObject({
      name: 'North Carolina',
      counts: { signedUp: 3, inHub: 2, groups: 1 },
    })
    expect(area(state).below!.title).toBe('Districts')
    expect(area(state).below!.rows[0].code).toBe('NC-11')
    const district = (await getMap(viewer, { kind: 'district', district: 'NC-11' }, NOW))!
    expect(district.view).toEqual(viewOf(shapes.districts['NC-11'].box))
    expect(district.state).toBe('NC')
    expect(district.districts).toHaveLength(14)
    expect(district.crumbs.map(({ path }) => path)).toEqual(['/map', '/map/nc'])
    expect(area(district)).toMatchObject({
      name: 'NC-11',
      counts: { signedUp: 3, inHub: 2 },
      below: null,
    })
    // A state's one district at large.
    const alaska = (await getMap(viewer, { kind: 'district', district: 'AK-AL' }, NOW))!
    expect(area(alaska).name).toBe('Alaska at large')
  })

  it('is a point: the bounds of its 50-mile ring', async () => {
    const own = (await getMap(viewer, { kind: 'you' }, NOW))!
    expect(own.view).toEqual(viewOf(own.you!.ring.box, 0.1))
    expect(point(own)).toMatchObject({
      of: 'you',
      name: 'Asheville, NC',
      near: { signedUp: 3, inHub: 2 },
    })
    const place = (await getMap(viewer, { kind: 'place', id: 'new-york-ny' }, NOW))!
    expect(point(place)).toMatchObject({
      of: 'place',
      name: 'New York, NY',
      group: null,
      event: null,
      near: { signedUp: 1, inHub: 1 },
    })
    expect(place.crumbs.map(({ path }) => path)).toEqual(['/map', '/map/ny'])
    expect(await getMap(viewer, { kind: 'place', id: 'atlantis' }, NOW)).toBeNull()
  })
})
