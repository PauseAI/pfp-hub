import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import {
  districtsOf,
  placeById,
  placeOfZip,
  residentsOf,
  ringOf,
  spotAt,
  spotOfZip,
  US_VIEW,
  viewOf,
  type Selection,
} from '@/lib/map'
import { forgetEvents } from '@/lib/luma'
import { pointOfTown } from '@/lib/places'
import { filterOf, passes } from '@/lib/people-filter'
import { milesBetween } from '@/lib/zip'
import { getMap, nextOnlineEvent, type AreaPanel, type MapData, type PointPanel } from './map'
import type { Person } from './people'
import { prisma } from './prisma'
import { createCommunity } from './teams'

// Rule 54 of data/rules.ts, and what else the map shows (the vault's task "add a events and
// groups map", Spec), on a small world around Asheville (28801), with one member each in New
// York and Chicago, and the events of the calendar's fixture as of 2026-11-29: a rally in New
// York, one in Washington, a workshop online.

const NOW = new Date('2026-11-29T12:00:00Z')
const RALLY = 'evt-7bHePD5a0jGCxex'
const CAPITOL = 'evt-jWZWY9w5JPHRVBe'

let viewer: Person, near: Person, inNewYork: Person, noZip: Person
let outside: Person, unconfirmed: Person
let community: { id: string; slug: string }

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
  // A local circle in Asheville, placed at its creator's ZIP code; a hidden local group;
  // a local circle without a ZIP code; and a national team. An area's numbers count no
  // local circle among its local groups (since 2026-12-01): here they count none.
  community = await createGroup({
    kind: 'local_community',
    byApplication: false,
    name: 'Asheville for a Pause',
    slug: 'asheville',
    place: 'Asheville, NC',
    zip: '28806',
    creatorId: near.id,
    description: 'We meet on Tuesdays.\n\nMore below.',
  })
  await createMembership(near.id, community.id, 'member')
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
/** Rule 54: how many more are on the newsletter is an admin's alone; the viewer is none. */
const asAdmin = (person: Person): Person => ({ ...person, isAdmin: true })
/** What an admin reads within 30 miles of a point, from `from`'s own map. */
const counted = async (selection: Selection, from = viewer) =>
  point((await getMap(asAdmin(from), selection, NOW))!).near

describe('rule 54: anyone in the hub reads how many members there are, and an admin how many more are on the newsletter', () => {
  it('counts as a member whoever is in the hub, and on the newsletter whoever else confirmed their address and has a ZIP code in a state', async () => {
    const map = await us(asAdmin(viewer))
    // Members: the viewer, Nell, Nat, Cy (in the hub, unconfirmed) and Zed, who has no ZIP code.
    // On the newsletter besides: Olga (confirmed, outside): not who did not confirm, or who
    // lives in a territory.
    expect(map.us).toEqual({ members: 5, newsletter: 1, groups: 0 })
    const state = (code: string) => map.states.find((row) => row.code === code)!
    expect(state('NC')).toMatchObject({
      name: 'North Carolina',
      members: 2,
      newsletter: 1,
      groups: 0,
    })
    expect(state('NY')).toMatchObject({ members: 1, newsletter: 0, groups: 0, path: '/map/ny' })
    expect(state('IL')).toMatchObject({ members: 1, newsletter: 0 })
    expect(state('CA')).toMatchObject({ members: 0, newsletter: 0, share: 0 })
    // A state counts by ZIP code: the US's numbers are the states' and Zed's.
    expect(map.states).toHaveLength(51)
    expect(map.states.reduce((sum, row) => sum + row.newsletter!, 0)).toBe(map.us.newsletter)
    expect(map.states.reduce((sum, row) => sum + row.members, 0)).toBe(map.us.members - 1)
  })

  it('leaves out of the newsletter’s number whoever unsubscribed from it, and counts a member who did as a member', async () => {
    const before = await us(asAdmin(viewer))
    await createPerson({
      zip: '28804',
      state: 'NC',
      standing: 'signed_up',
      emailVerified: true,
      newsletterUnsubscribedAt: new Date(),
    })
    await createPerson({ zip: '28804', state: 'NC', newsletterUnsubscribedAt: new Date() })
    const after = await us(asAdmin(viewer))
    expect(after.us).toEqual({ ...before.us, members: before.us.members + 1 })
    expect(await counted({ kind: 'you' })).toEqual({ members: 3, newsletter: 1 })
  })

  it('counts a member without a ZIP code in a state in the US alone: on no dot, in no other area, last in the US’s list but their own', async () => {
    // In the hub with a ZIP code of Puerto Rico, and one of no region the Census knows.
    await createPerson({ name: 'Pia Rico', zip: '00907', state: 'PR' })
    await createPerson({ name: 'Al Nowhere', zip: '00001' })
    const map = await us()
    expect(map.us).toEqual({ members: 7, groups: 0 })
    const all = await us(asAdmin(viewer))
    expect(all.us).toEqual({ members: 7, newsletter: 1, groups: 0 })
    const states = (key: 'members' | 'newsletter') =>
      all.states.reduce((sum, row) => sum + row[key]!, 0)
    expect([states('members'), states('newsletter')]).toEqual([4, 1])
    expect(map.dots.reduce((sum, dot) => sum + dot.members, 0)).toBe(4)
    // Last in the US's list, as listPeople orders them: by their names as the viewer reads them
    // (rule 6).
    const people = area(map).people
    expect(names(people.slice(-3))).toEqual(['Al N.', 'Pia R.', 'Zed N.'])
    expect(people.slice(-3).every(({ miles }) => miles === null)).toBe(true)
    expect(people).toHaveLength(7)
    // But in their own list, where they stand first, whole, as a viewer with a ZIP code does
    // (since 2026-12-01: before, last, behind "Show 50 more"); nothing is so many miles from them.
    const own = area(await us(noZip)).people
    expect(names(own)).toEqual([
      'Zed Nozip',
      'Cy C.',
      'Nat Y.',
      'Nell N.',
      'Vera V.',
      'Al N.',
      'Pia R.',
    ])
    expect(own[0]).toMatchObject({ id: noZip.id, you: true, town: null, miles: null })
    expect(own.every(({ miles }) => miles === null)).toBe(true)
    // Where they live, as People said it; in no state's, district's or point's list.
    expect(area(map).people.find(({ name }) => name === 'Pia R.')!.town).toBe('San Juan, PR')
    for (const selection of [
      { kind: 'state', state: 'NC' },
      { kind: 'district', district: 'NC-11' },
      { kind: 'you' },
      { kind: 'place', id: 'new-york-ny' },
    ] as const) {
      const people = names((await getMap(viewer, selection, NOW))!.panel.people)
      for (const name of ['Al N.', 'Pia R.', 'Zed N.']) {
        expect(people, selection.kind).not.toContain(name)
      }
    }
  })

  it('counts members per town area, as a dot at its fixed centre: whoever only signed up is on no map', async () => {
    const map = await us()
    const asheville = placeById('asheville-nc')!
    expect(map.dots).toHaveLength(3)
    // Its two members, without Olga: a dot has no number of who signed up.
    expect(map.dots.find(({ id }) => id === 'asheville-nc')).toEqual({
      id: 'asheville-nc',
      name: 'Asheville',
      state: 'NC',
      x: asheville.x,
      y: asheville.y,
      path: '/map/places/asheville-nc',
      members: 2,
    })
    expect(map.largest).toBe(2)
    // A town where somebody signed up and nobody is a member has no dot.
    await createPerson({ zip: '90012', state: 'CA', standing: 'signed_up', emailVerified: true })
    const after = await us(asAdmin(viewer))
    expect(after.us).toEqual({ members: 5, newsletter: 2, groups: 0 })
    expect(after.dots.map(({ id }) => id).sort()).toEqual(map.dots.map(({ id }) => id).sort())
    expect(JSON.stringify(after.dots)).not.toContain('newsletter')
  })

  it('counts per district, and says each area’s members per million residents', async () => {
    const inState = (await getMap(asAdmin(viewer), { kind: 'state', state: 'NC' }, NOW))!
    expect(inState.state).toBe('NC')
    expect(inState.districts).toHaveLength(14)
    const district = inState.districts!.find(({ code }) => code === 'NC-11')!
    expect(district).toMatchObject({
      name: 'NC-11',
      path: '/map/nc-11',
      members: 2,
      newsletter: 1,
      groups: 0,
    })
    expect(inState.districts!.reduce((sum, row) => sum + row.newsletter!, 0)).toBe(1)
    // A state's share by its residents; a district's by a fourteenth of them.
    const state = inState.states.find(({ code }) => code === 'NC')!
    expect(state.share).toBeCloseTo((2 / residentsOf('NC')) * 1e6, 10)
    expect(state.share).toBeCloseTo(0.1786, 3)
    expect(district.share).toBeCloseTo(state.share * 14, 10)
    expect(inState.districts!.find(({ code }) => code === 'NC-1')!.share).toBe(0)
  })

  it('gives the same members to a trial member and an admin, how many more are on the newsletter to the admin alone, and nothing to whoever is outside', async () => {
    const admin = await createPerson({ isAdmin: true, zip: '28801', state: 'NC' })
    const { members, groups } = (await us(admin)).us
    expect((await us(near)).us).toEqual({ members, groups })
    expect((await us(admin)).us).toEqual({ members, newsletter: 1, groups })
    // In no part of the map of whoever is no admin: no area's, row's or point's numbers.
    for (const selection of [
      { kind: 'us' },
      { kind: 'state', state: 'NC' },
      { kind: 'district', district: 'NC-11' },
      { kind: 'you' },
      { kind: 'place', id: 'asheville-nc' },
      { kind: 'group', slug: 'asheville' },
      { kind: 'event', id: RALLY },
    ] as const) {
      for (const person of [viewer, near]) {
        const all = JSON.stringify(await getMap(person, selection, NOW))
        expect(all, `${person.name} ${selection.kind}`).not.toContain('"newsletter"')
      }
      const all = JSON.stringify(await getMap(admin, selection, NOW))
      expect(all, selection.kind).toContain('"newsletter"')
    }
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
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
      // Nobody's ZIP code, the viewer's own and the group's (its creator's) included. Read
      // without the ids, which are random: five digits in a row of one read as a ZIP code.
      const noIds = all.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '')
      for (const zip of ['28801', '28806', '28804', '28803', '10025', '60614']) {
        expect(noIds, `${selection.kind} ${zip}`).not.toContain(zip)
      }
      expect(all).not.toContain(viewer.email)
      expect(all).not.toContain(outside.id)
      expect(all).not.toContain(unconfirmed.id)
    }
  })
})

describe('within 30 miles of a point', () => {
  it('counts whoever’s ZIP code’s centre lies there, members and the newsletter alike', async () => {
    // Around Asheville: the viewer and Nell, and Olga, who is on the newsletter.
    expect(await counted({ kind: 'you' })).toEqual({ members: 2, newsletter: 1 })
    // By the ZIP code, not by its town area: Flag Pond, Tennessee (37657) is 29 miles from the
    // viewer's ZIP code, in the town area of Johnson City, whose centre is 52 miles off; Boone
    // (28607) is 67 miles off.
    expect(milesBetween('28801', '37657')).toBeLessThan(30)
    expect(placeOfZip('37657')!.id).toBe('johnson-city-tn')
    expect(milesBetween('28801', '28607')).toBeGreaterThan(30)
    await createPerson({ name: 'Flo Flagpond', zip: '37657', state: 'TN' })
    const boone = await createPerson({ name: 'Bo Boone', zip: '28607', state: 'NC' })
    await createPerson({ zip: '28607', state: 'NC', standing: 'signed_up', emailVerified: true })
    const after = (await getMap(viewer, { kind: 'you' }, NOW))!
    expect(await counted({ kind: 'you' })).toEqual({ members: 3, newsletter: 1 })
    expect(names(point(after).people)).toEqual(['Vera Viewer', 'Nell N.', 'Flo F.'])
    // Her town area's dot stands at its centre, outside the ring: no town of the ring's list.
    expect(point(after).towns.map(({ id }) => id)).toEqual(['asheville-nc'])
    // From Boone, the others are the ones who are far.
    const fromBoone = point((await getMap(boone, { kind: 'you' }, NOW))!)
    expect(await counted({ kind: 'you' }, boone)).toEqual({ members: 1, newsletter: 1 })
    expect(names(fromBoone.people)).toEqual(['Bo Boone'])
  })

  it('lists the town areas with a member whose centre lies there, by members', async () => {
    const own = point((await getMap(viewer, { kind: 'you' }, NOW))!)
    expect(own.towns.map(({ id, members }) => [id, members])).toEqual([['asheville-nc', 2]])
    const york = point((await getMap(viewer, { kind: 'place', id: 'new-york-ny' }, NOW))!)
    expect(york.towns.map(({ id, members }) => [id, members])).toEqual([['new-york-ny', 1]])
    expect(york.near).toEqual({ members: 1 })
  })
})

describe('the people of the map', () => {
  it('lists the members, the viewer among them and marked, nearest the viewer first', async () => {
    const people = area(await us()).people
    // Zed, who has no ZIP code, last.
    expect(names(people)).toEqual(['Vera Viewer', 'Nell N.', 'Cy C.', 'Nat Y.', 'Zed N.'])
    expect(people.map(({ you }) => you)).toEqual([true, false, false, false, false])
    expect(people[4]).toMatchObject({ town: null, miles: null })
    expect(people[0]).toMatchObject({ id: viewer.id, town: 'Asheville, NC', miles: 0 })
    expect(people[1]).toEqual({
      id: near.id,
      name: 'Nell N.',
      standing: 'trial',
      isAdmin: false,
      leads: null,
      interests: [],
      hours: null,
      // "Message" beside them (rule 62): both have messaging, as everyone in the tests has.
      messaging: true,
      town: 'Asheville, NC',
      // In steps of 5 from the viewer's own ZIP code too: 28806 is 3 miles from 28801.
      miles: 5,
      you: false,
    })
    // As many as the area's members.
    expect(people).toHaveLength((await us()).us.members)
  })

  it('gives each their interests and hours, for the page’s filters', async () => {
    await createPerson({
      name: 'Ida Interested',
      zip: '28805',
      state: 'NC',
      interests: ['design', 'writing'],
      hours: 'from_5_to_10',
    })
    const ida = area(await us()).people.find(({ name }) => name === 'Ida I.')!
    expect(ida).toMatchObject({ interests: ['design', 'writing'], hours: 'from_5_to_10' })
  })

  it('lists those who live in a state, or in a district', async () => {
    const inState = async (state: string) =>
      names(area((await getMap(viewer, { kind: 'state', state }, NOW))!).people)
    expect(await inState('NC')).toEqual(['Vera Viewer', 'Nell N.'])
    expect(await inState('NY')).toEqual(['Nat Y.'])
    expect(await inState('CA')).toEqual([])
    const inDistrict = async (district: string) =>
      names(area((await getMap(viewer, { kind: 'district', district }, NOW))!).people)
    expect(await inDistrict('NC-11')).toEqual(['Vera Viewer', 'Nell N.'])
    expect(await inDistrict('NC-1')).toEqual([])
  })

  it('lists around a point those within 30 miles of it, nearest the point first', async () => {
    const from = async (selection: Parameters<typeof getMap>[1], person = viewer) =>
      point((await getMap(person, selection, NOW))!).people
    // Around Asheville's centre: the two of Asheville, not Chicago's or New York's.
    const ofPlace = await from({ kind: 'place', id: 'asheville-nc' })
    expect(names(ofPlace).sort()).toEqual(['Nell N.', 'Vera Viewer'])
    expect(ofPlace.find(({ you }) => you)!.name).toBe('Vera Viewer')
    // Around New York's, the one of New York, who is the viewer there.
    const york = await from({ kind: 'place', id: 'new-york-ny' }, inNewYork)
    expect(york.map(({ name, you }) => [name, you])).toEqual([['Nat York', true]])
    expect(await from({ kind: 'place', id: 'new-york-ny' })).toMatchObject([
      { name: 'Nat Y.', you: false },
    ])
    // As many as the ring's members.
    const map = (await getMap(viewer, { kind: 'group', slug: 'asheville' }, NOW))!
    expect(point(map).people).toHaveLength(point(map).near.members)
  })

  it('says their miles in steps of 5, from the viewer’s own ZIP code as from any other point, and lists them in that order', async () => {
    const from = async (selection: Parameters<typeof getMap>[1], person = viewer) =>
      point((await getMap(person, selection, NOW))!).people
    // From a place, a group, an event: nobody's miles tell their ZIP code, the viewer's neither.
    const ofPlace = await from({ kind: 'place', id: 'asheville-nc' })
    expect(ofPlace.map(({ miles }) => miles)).toEqual([5, 5])
    expect((await from({ kind: 'group', slug: 'asheville' })).map(({ miles }) => miles)).toEqual([
      5, 5,
    ])
    expect((await from({ kind: 'event', id: RALLY }, near))[0]).toMatchObject({
      name: 'Nat Y.',
      miles: 5,
    })
    // From the viewer's own ZIP code too: the viewer first, whose own row says no miles.
    const ofOwn = await from({ kind: 'you' })
    expect(ofOwn.map(({ name, miles }) => [name, miles])).toEqual([
      ['Vera Viewer', 0],
      ['Nell N.', 5],
    ])
    // Of an area's people as well: Chicago's and New York's are whole steps of 5 away.
    const all = area(await us()).people
    expect(all.map(({ miles }) => miles)).toEqual([0, 5, 515, 590, null])
    expect(Math.round(milesBetween('28801', '60614')! / 5) * 5).toBe(515)
    // Within a step the order is by name, not by the miles behind it: Abe is 4.8 miles off,
    // Nell 3.7.
    await createPerson({ name: 'Abe Also', zip: '28803', state: 'NC' })
    expect(milesBetween('28801', '28803')).toBeGreaterThan(milesBetween('28801', '28806')!)
    expect(names(area(await us()).people).slice(0, 3)).toEqual(['Vera Viewer', 'Abe A.', 'Nell N.'])
  })

  it('finds a name typed into the page’s field as the viewer reads it, so a last name they read as its initial finds nobody (rule 6)', async () => {
    // As the panel filters the people it was given (lib/people-filter.ts).
    const found = async (name: string, person = viewer) =>
      names(area(await us(person)).people.filter((one) => passes(one, filterOf({ name }))))
    // Vera reads Nell Near as "Nell N.": her last name, whole or in part, finds nobody, as it
    // would if the search ran over the name as it is stored.
    expect((await prisma.user.findUnique({ where: { id: near.id } }))?.name).toBe('Nell Near')
    for (const typed of ['Near', 'near', 'ear', 'Nell Near', 'l ne']) {
      expect(await found(typed)).toEqual([])
    }
    // What she reads finds her, any part of it, capitals aside; her own name whole.
    expect(await found('nell')).toEqual(['Nell N.'])
    expect(await found(' NELL N. ')).toEqual(['Nell N.'])
    expect(await found('l n')).toEqual(['Nell N.'])
    expect(await found('viewer')).toEqual(['Vera Viewer'])
    // An admin reads every name whole, and finds it so; and so does the lead of a group that
    // somebody is in, of its members' names.
    expect(await found('near', asAdmin(viewer))).toEqual(['Nell Near'])
    const lead = await createPerson({ name: 'Lou Lead' })
    const group = await createGroup({ kind: 'national_team', leadId: lead.id })
    await createMembership(inNewYork.id, group.id, 'member')
    expect(await found('york', lead)).toEqual(['Nat York'])
    expect(await found('york')).toEqual([])
    expect(await found('near', lead)).toEqual([])
  })
})

describe('the viewer’s own position', () => {
  it('is their town area’s dot, which is theirs, with their town and their own view; nothing stands at their ZIP code', async () => {
    const map = await us()
    expect(map.you).toEqual({ town: 'Asheville, NC', place: 'asheville-nc', path: '/map/you' })
    // The dot is the town area's, at its fixed centre, with all its members: not their spot.
    const dot = map.dots.find(({ id }) => id === map.you!.place)!
    expect(dot).toMatchObject({ members: 2, x: placeById('asheville-nc')!.x })
    expect([dot.x, dot.y]).not.toEqual([spotOfZip('28801')!.x, spotOfZip('28801')!.y])
    expect(JSON.stringify(map.you)).not.toContain('28801')
    // By the ZIP code's town area, as the member is counted: Rutherfordton's is Salisbury's.
    const ruth = await createPerson({ name: 'Ruth Rutherfordton', zip: '28139', state: 'NC' })
    const hers = await us(ruth)
    expect(hers.you).toMatchObject({ town: 'Rutherfordton, NC', place: 'salisbury-nc' })
    expect(hers.dots.find(({ id }) => id === 'salisbury-nc')).toMatchObject({ members: 1 })
    expect((await us(inNewYork)).you).toMatchObject({ town: 'New York, NY', place: 'new-york-ny' })
  })

  it('has a view of its own: its ring, its state’s districts, and never which district is theirs', async () => {
    const own = (await getMap(viewer, { kind: 'you' }, NOW))!
    expect(point(own)).toMatchObject({ of: 'you', name: 'Asheville, NC', group: null, event: null })
    expect(point(own).ring).toEqual(ringOf(spotOfZip('28801')!))
    expect(own.crumbs.map(({ path }) => path)).toEqual(['/map', '/map/nc'])
    // The districts of their state are drawn, all 14, none named as theirs.
    expect(own.state).toBe('NC')
    expect(own.districts).toHaveLength(14)
    expect(JSON.stringify([own.you, own.panel.name, own.crumbs, own.selection])).not.toContain(
      'NC-11',
    )
  })

  it('has nothing of whoever has no ZIP code on the map: the page asks for one', async () => {
    expect((await us(noZip)).you).toBeNull()
    expect(await getMap(noZip, { kind: 'you' }, NOW)).toBeNull()
    // Everything else is theirs all the same, without miles; they are first in the US's list
    // (since 2026-12-01; before, last).
    const people = area(await us(noZip)).people
    expect(people.every(({ miles }) => miles === null)).toBe(true)
    expect(names(people)).toEqual(['Zed Nozip', 'Cy C.', 'Nat Y.', 'Nell N.', 'Vera V.'])
    expect(people.map(({ you }) => you)).toEqual([true, false, false, false, false])
    // The page asks for a ZIP code of whoever has none, or one of no region; not of whoever
    // has one that is on no map (Puerto Rico's): they have told us.
    expect((await us(noZip)).needsZip).toBe(true)
    expect((await us()).needsZip).toBe(false)
    const abroad = await createPerson({ zip: '00907', state: 'PR' })
    expect(await us(abroad)).toMatchObject({ you: null, needsZip: false })
    const unknown = await createPerson({ zip: '00000' })
    expect(await us(unknown)).toMatchObject({ you: null, needsZip: true })
  })

  it('lists the local groups near them, theirs too', async () => {
    const own = point((await getMap(near, { kind: 'you' }, NOW))!)
    expect(own.groups).toMatchObject([{ slug: 'asheville', way: null, access: 'member' }])
    // In New York there is none within 30 miles: the page offers "Start a local circle" there,
    // to whoever is in a local team too (rule 42; since 2026-12-08).
    const york = (await getMap(inNewYork, { kind: 'you' }, NOW))!
    expect(point(york).groups).toEqual([])
  })
})

describe('the local groups of the map', () => {
  it('stand at their town’s point, never at their ZIP code', async () => {
    const map = await us()
    const asheville = spotAt(...pointOfTown('Asheville', 'NC')!)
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
    // Its miles are from its town's point too, not from its creator's ZIP code.
    const centre = [asheville.lat, asheville.lon]
    const own = spotOfZip('28801')!
    expect(map.groups[0].miles).toBeCloseTo(
      Math.hypot((centre[0] - own.lat) * 69.09, (centre[1] - own.lon) * 69.09 * Math.cos(0.62)),
      0,
    )
    expect(map.groups[0].miles).not.toBeCloseTo(milesBetween('28801', '28806')!, 3)
  })

  it('stand in their town when created in the hub, at its point', async () => {
    // Nat, of Manhattan, creates a group for Hendersonville, North Carolina: it stands at
    // Hendersonville's point, 18 miles from Asheville's, not in New York.
    const created = (await createCommunity(inNewYork, {
      town: 'Hendersonville',
      state: 'NC',
      description: 'A new group.',
    }))!
    const map = await us()
    const group = map.groups.find(({ slug }) => slug === created.slug)!
    const town = spotAt(...pointOfTown('Hendersonville', 'NC')!)
    expect(group).toMatchObject({ place: 'Hendersonville, NC', state: 'NC' })
    expect([group.x, group.y]).toEqual([town.x, town.y])
    // An area counts its local groups alone (since 2026-12-01): North Carolina's two are
    // local circles, until this one becomes a local group.
    const inNC = async () => (await us()).states.find(({ code }) => code === 'NC')!.groups
    expect(await inNC()).toBe(0)
    await prisma.group.update({ where: { id: created.id }, data: { kind: 'local_group' } })
    expect(await inNC()).toBe(1)
    expect((await us()).us.groups).toBe(1)
    expect(map.states.find(({ code }) => code === 'NY')!.groups).toBe(0)
    // Within 30 miles of the viewer in Asheville, and not of its creator.
    const own = async (person: Person) =>
      point((await getMap(person, { kind: 'you' }, NOW))!).groups.map(({ slug }) => slug)
    expect(await own(viewer)).toContain(created.slug)
    expect(await own(inNewYork)).toEqual([])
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

  it('are listed in their state and district, and around a point within 30 miles', async () => {
    const groups = async (selection: Parameters<typeof getMap>[1]) =>
      (await getMap(viewer, selection, NOW))!.panel.groups.map(({ slug }) => slug)
    expect(await groups({ kind: 'state', state: 'NC' })).toEqual(['asheville'])
    expect(await groups({ kind: 'state', state: 'NY' })).toEqual([])
    expect(await groups({ kind: 'district', district: 'NC-11' })).toEqual(['asheville'])
    expect(await groups({ kind: 'place', id: 'asheville-nc' })).toEqual(['asheville'])
    expect(await groups({ kind: 'place', id: 'new-york-ny' })).toEqual([])
    expect(await groups({ kind: 'you' })).toEqual(['asheville'])
  })

  it('have a view of their own: the group’s card, and what is within 30 miles of it', async () => {
    const map = (await getMap(viewer, { kind: 'group', slug: 'asheville' }, NOW))!
    const panel = point(map)
    expect(panel).toMatchObject({
      of: 'group',
      name: 'Asheville for a Pause',
      near: { members: 2 },
    })
    expect(panel.group).toMatchObject({ slug: 'asheville', way: 'join', size: 1 })
    // The group itself is its card, not one of the groups around it.
    expect(panel.groups).toEqual([])
    expect(map.crumbs.map(({ name }) => name)).toEqual(['United States', 'North Carolina'])
    // The districts of its state are drawn around it.
    expect(map.state).toBe('NC')
    expect(map.districts).toHaveLength(14)
    const asheville = spotAt(...pointOfTown('Asheville', 'NC')!)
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

  it('have a view of their own while they are ahead; around a point, those within 30 miles, else the nearest', async () => {
    const map = (await getMap(inNewYork, { kind: 'event', id: RALLY }, NOW))!
    const panel = point(map)
    expect(panel).toMatchObject({ of: 'event', name: 'Rally to ban RSI - New York' })
    expect(panel.event).toMatchObject({ id: RALLY, day: 'Sat, Dec 5' })
    expect(map.crumbs.map(({ name }) => name)).toEqual(['United States', 'New York'])
    // No other event within 30 miles: the nearest one, 200 miles off.
    expect(panel.events).toEqual([])
    expect(panel.nearestEvent).toMatchObject({ id: CAPITOL })
    expect(panel.nearestEvent!.miles).toBeGreaterThan(190)
    // Around New York, the rally is within 30 miles.
    const around = point((await getMap(inNewYork, { kind: 'place', id: 'new-york-ny' }, NOW))!)
    expect(around.events.map(({ id }) => id)).toEqual([RALLY])
    expect(around.nearestEvent).toBeNull()
    // An online event, one that is over and one there never was have none.
    for (const id of ['evt-PfLeA15ioPkoBdl', 'evt-CKTXf2u1oB1GJxl', 'evt-nope']) {
      expect(await getMap(viewer, { kind: 'event', id }, NOW), id).toBeNull()
    }
  })
})

describe('our next online event, the line below the title of Projects', () => {
  it('is the soonest online one that is not over, by Eastern time, for whoever is in the hub', async () => {
    expect(await nextOnlineEvent(viewer, NOW)).toEqual({
      title: 'December Workshop: Meet your members of Congress!',
      day: 'Thu, Dec 3',
      time: '8:00 PM EST',
      url: 'https://luma.com/y8yjx1a8',
    })
    expect(await nextOnlineEvent(outside, NOW)).toBeNull()
  })

  describe('of a calendar of our own', () => {
    // Online without coordinates, in person with them.
    const event = (id: string, title: string, start: string, geo?: string) =>
      [
        'BEGIN:VEVENT',
        `DTSTART:${start}`,
        `UID:${id}@events.lu.ma`,
        `SUMMARY:${title}`,
        `LOCATION:https://luma.com/event/${id}`,
        ...(geo ? [`GEO:${geo}`] : []),
        'END:VEVENT',
      ].join('\r\n')
    const over = event('evt-over', 'Social hour', '20261128T230000Z')
    const rally = event('evt-rally', 'Rally', '20261201T170000Z', '40.7358;-73.9905')
    const call = event('evt-call', 'Onboarding call', '20261202T010000Z')
    let events: string[] = []

    beforeEach(() => {
      forgetEvents()
      process.env.LUMA_CALENDAR_ICS = 'https://calendar.test/feed.ics'
      const calendar = async () => ['BEGIN:VCALENDAR', ...events, 'END:VCALENDAR'].join('\r\n')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, status: 200, text: calendar }) as Response),
      )
    })
    afterEach(() => {
      delete process.env.LUMA_CALENDAR_ICS
      vi.unstubAllGlobals()
      forgetEvents()
    })

    it('passes over one that is over and one in person', async () => {
      events = [over, rally, call]
      expect(await nextOnlineEvent(viewer, NOW)).toEqual({
        title: 'Onboarding call',
        day: 'Tue, Dec 1',
        time: '8:00 PM EST',
        url: 'https://luma.com/event/evt-call',
      })
    })

    it('is none where every one ahead is in person', async () => {
      events = [over, rally]
      expect(await nextOnlineEvent(viewer, NOW)).toBeNull()
    })
  })
})

describe('an event whose venue is off the map, or beside a state line', () => {
  // A calendar of our own, as the hub reads the real one: from its address.
  const event = (id: string, title: string, location: string, geo: string) =>
    [
      'BEGIN:VEVENT',
      'DTSTART:20261212T180000Z',
      'DTEND:20261212T200000Z',
      `UID:${id}@events.lu.ma`,
      `SUMMARY:${title}`,
      `LOCATION:${location}`,
      `GEO:${geo}`,
      'END:VEVENT',
    ].join('\r\n')
  const calendar = [
    'BEGIN:VCALENDAR',
    event(
      'evt-london',
      'Vigil in London',
      'Parliament Square\\, London SW1P 3JX\\, UK',
      '51.5007;-0.1246',
    ),
    event(
      'evt-line',
      'Rally on the state line',
      '100 State Line Ave\\, Texarkana\\, AR 71854\\, USA',
      '33.4012;-94.042',
    ),
    'END:VCALENDAR',
  ].join('\r\n')

  beforeEach(() => {
    forgetEvents()
    process.env.LUMA_CALENDAR_ICS = 'https://calendar.test/feed.ics'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, text: async () => calendar }) as Response),
    )
  })
  afterEach(() => {
    delete process.env.LUMA_CALENDAR_ICS
    vi.unstubAllGlobals()
    forgetEvents()
  })

  it('lists one abroad for the US alone, in person at its venue, on no map and without a view', async () => {
    const map = await us()
    const london = area(map).events.find(({ id }) => id === 'evt-london')!
    expect(london).toEqual({
      id: 'evt-london',
      title: 'Vigil in London',
      // By Eastern time, as an online one.
      day: 'Sat, Dec 12',
      time: '1:00 PM EST',
      url: 'https://luma.com/event/evt-london',
      online: false,
      venue: 'Parliament Square, London SW1P 3JX, UK',
      state: null,
      x: null,
      y: null,
      miles: null,
      path: null,
    })
    expect(map.events.map(({ id }) => id)).toEqual(['evt-line'])
    expect(await getMap(viewer, { kind: 'event', id: 'evt-london' }, NOW)).toBeNull()
    for (const state of ['NY', 'AR', 'ME']) {
      const inState = area((await getMap(viewer, { kind: 'state', state }, NOW))!).events
      expect(inState.map(({ id }) => id)).not.toContain('evt-london')
    }
    // Around a point it is no event's nearest either.
    const own = point((await getMap(viewer, { kind: 'you' }, NOW))!)
    expect(own.nearestEvent).toMatchObject({ id: 'evt-line' })
  })

  it('is in the state its address names, where the nearest ZIP code area is the next state’s', async () => {
    const map = await us()
    expect(map.events[0]).toMatchObject({ id: 'evt-line', state: 'AR', time: '12:00 PM CST' })
    const inState = async (state: string) =>
      area((await getMap(viewer, { kind: 'state', state }, NOW))!).events.map(({ id }) => id)
    expect(await inState('AR')).toEqual(['evt-line'])
    expect(await inState('TX')).toEqual([])
    const view = (await getMap(viewer, { kind: 'event', id: 'evt-line' }, NOW))!
    expect(view.crumbs.map(({ name }) => name)).toEqual(['United States', 'Arkansas'])
    // Once it is over it has no view, and is in no list. (The fixture's events never are: they
    // move with the day, lib/luma.ts.)
    const after = new Date('2026-12-13T00:00:00Z')
    expect(await getMap(viewer, { kind: 'event', id: 'evt-line' }, after)).toBeNull()
    expect(area((await getMap(viewer, { kind: 'us' }, after))!).events).toEqual([])
  })
})

describe('the view and the panel of a selection', () => {
  it('is the whole US, with its states by members', async () => {
    const map = await us()
    expect(map.view).toEqual(US_VIEW)
    expect(map.crumbs).toEqual([])
    expect(map.state).toBeNull()
    expect(map.districts).toBeNull()
    const panel = area(map)
    expect(panel).toMatchObject({ kind: 'area', name: 'United States', counts: map.us })
    expect(panel.below!.title).toBe('States')
    expect(panel.below!.rows.slice(0, 3).map(({ code }) => code)).toEqual(['NC', 'IL', 'NY'])
    expect(panel.towns).toBeNull()
    expect(panel.below!.rows).toHaveLength(51)
  })

  it('is a state, with its districts and towns by members, and a district, with none below it', async () => {
    const shapes = await districtsOf('NC')
    const state = (await getMap(viewer, { kind: 'state', state: 'NC' }, NOW))!
    expect(state.view).toEqual(viewOf(shapes.box))
    expect(state.crumbs).toEqual([{ name: 'United States', path: '/map' }])
    expect(area(state)).toMatchObject({
      name: 'North Carolina',
      counts: { members: 2, groups: 0 },
    })
    expect(area(state).below!.title).toBe('Districts')
    expect(area(state).below!.rows[0].code).toBe('NC-11')
    expect(area(state).towns).toMatchObject([{ id: 'asheville-nc', members: 2 }])
    const district = (await getMap(viewer, { kind: 'district', district: 'NC-11' }, NOW))!
    expect(district.view).toEqual(viewOf(shapes.districts['NC-11'].box))
    expect(district.state).toBe('NC')
    expect(district.districts).toHaveLength(14)
    expect(district.crumbs.map(({ path }) => path)).toEqual(['/map', '/map/nc'])
    expect(area(district)).toMatchObject({
      name: 'NC-11',
      counts: { members: 2 },
      below: null,
      towns: null,
    })
    // A state's one district at large.
    const alaska = (await getMap(viewer, { kind: 'district', district: 'AK-AL' }, NOW))!
    expect(area(alaska).name).toBe('Alaska at large')
  })

  it('is a point: the bounds of its 30-mile ring', async () => {
    const own = (await getMap(viewer, { kind: 'you' }, NOW))!
    expect(own.view).toEqual(viewOf(point(own).ring.box, 0.1))
    expect(point(own)).toMatchObject({
      of: 'you',
      name: 'Asheville, NC',
      near: { members: 2 },
    })
    const place = (await getMap(viewer, { kind: 'place', id: 'new-york-ny' }, NOW))!
    expect(point(place)).toMatchObject({
      of: 'place',
      name: 'New York, NY',
      group: null,
      event: null,
      near: { members: 1 },
    })
    expect(place.crumbs.map(({ path }) => path)).toEqual(['/map', '/map/ny'])
    expect(place.state).toBe('NY')
    expect(await getMap(viewer, { kind: 'place', id: 'atlantis' }, NOW)).toBeNull()
  })
})
