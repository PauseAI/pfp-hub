import { describe, expect, it } from 'vitest'
import {
  districtName,
  districtOfZip,
  districtsOf,
  DISTRICTS,
  dotRadius,
  inView,
  isDistrict,
  isState,
  mapPath,
  placeById,
  placeName,
  placeOfZip,
  PLACES,
  placesWithin,
  residentsOf,
  ringOf,
  SCALE,
  selectionAt,
  shadeFill,
  shadeOf,
  shareLabel,
  spotAt,
  spotOfGroup,
  spotOfZip,
  STATES,
  timeZoneOf,
  US_VIEW,
  viewOf,
  zipAt,
  zipOfVenue,
  zoomOf,
  type Selection,
} from './map'
import { POPULATION } from './population'
import { FRAME } from './projection'
import centroids from './zip-centroids.json'
import data from './zip3-states.json'
import { milesApart, pointOfZip, stateOfZip } from './zip'

// The map's geography (lib/map.ts), on the files that `npm run generate-map` wrote (lib/map/).

describe('the states and the districts', () => {
  it('has the 50 states and DC, and no territory', () => {
    expect(Object.keys(STATES)).toHaveLength(51)
    expect(isState('NY') && isState('DC') && isState('AK') && isState('HI')).toBe(true)
    expect(isState('PR') || isState('GU') || isState('ny')).toBe(false)
    expect(STATES.NY.name).toBe('New York')
    for (const { d, box, at } of Object.values(STATES)) {
      expect(d.startsWith('M')).toBe(true)
      expect(box[0]).toBeLessThan(box[2])
      expect(box[1]).toBeLessThan(box[3])
      // A state's label stands within its bounds.
      expect(at[0]).toBeGreaterThanOrEqual(box[0])
      expect(at[0]).toBeLessThanOrEqual(box[2])
    }
  })

  it('has Alaska and Hawaii in their insets, left of Texas, and nothing else there', () => {
    const inset = (code: string) => {
      const [x0, y0, x1, y1] = STATES[code].box
      return x1 < 340 && y0 > 460 && y1 <= FRAME.height && x0 > -70
    }
    expect(inset('AK') && inset('HI')).toBe(true)
    expect(STATES.AK.box[2]).toBeLessThan(STATES.HI.box[0])
    expect(Object.keys(STATES).filter(inset)).toEqual(['AK', 'HI'])
  })

  it('has the 436 districts of the 120th Congress, each state’s in its own file', async () => {
    expect(DISTRICTS).toHaveLength(436)
    expect(isDistrict('NY-12') && isDistrict('AK-AL') && isDistrict('DC-AL')).toBe(true)
    expect(isDistrict('NY-27') || isDistrict('AK-1') || isDistrict('PR-AL')).toBe(false)
    expect(DISTRICTS.filter((code) => code.startsWith('NY-'))).toHaveLength(26)
    expect(DISTRICTS.filter((code) => code.startsWith('TX-'))).toHaveLength(38)
    expect(districtName('NY-12')).toBe('NY-12')
    expect(districtName('AK-AL')).toBe('Alaska at large')
    const all: string[] = []
    for (const state of Object.keys(STATES))
      all.push(...Object.keys((await districtsOf(state)).districts))
    expect(all.sort()).toEqual([...DISTRICTS].sort())
  })

  it('nests each district in its state', async () => {
    for (const state of ['NY', 'TX', 'CA', 'AK', 'HI', 'DC', 'WY']) {
      const { outline, box, districts } = await districtsOf(state)
      expect(outline.startsWith('M')).toBe(true)
      for (const district of Object.values(districts)) {
        expect(district.box[0]).toBeGreaterThanOrEqual(box[0] - 0.02)
        expect(district.box[1]).toBeGreaterThanOrEqual(box[1] - 0.02)
        expect(district.box[2]).toBeLessThanOrEqual(box[2] + 0.02)
        expect(district.box[3]).toBeLessThanOrEqual(box[3] + 0.02)
      }
      // The fine outline lies where the state's outline for the whole US does, to a unit or
      // two; of Hawaii that one leaves out Niihau, 10 units to the west.
      const coarse = STATES[state].box
      const near = state === 'HI' ? 12 : 2.5
      for (const side of [0, 1, 2, 3]) expect(Math.abs(box[side] - coarse[side])).toBeLessThan(near)
    }
    // A state of one district is that district.
    const alaska = await districtsOf('AK')
    expect(alaska.outline).toBe(alaska.districts['AK-AL'].d)
  })

  it('has a large state’s districts again for its whole view: the same shapes in fewer bytes', async () => {
    const wide = Object.keys(STATES).filter((state) => STATES[state].wide)
    expect(wide).toEqual(expect.arrayContaining(['TX', 'CA', 'AK', 'FL', 'NY', 'PA']))
    // A small state's own view is zoomed in too far for them.
    for (const small of ['DC', 'RI', 'DE', 'CT', 'MA', 'MD', 'NJ'])
      expect(wide).not.toContain(small)
    const bytes = (shapes: Awaited<ReturnType<typeof districtsOf>>) => JSON.stringify(shapes).length
    for (const state of wide) {
      const [fine, coarse] = [await districtsOf(state), await districtsOf(state, true)]
      expect(Object.keys(coarse.districts)).toEqual(Object.keys(fine.districts))
      expect(bytes(coarse)).toBeLessThan(bytes(fine))
      // The same bounds, but for an islet too small to see in that view (Michigan's
      // northernmost, the last of Florida's Keys): to a unit and a half.
      for (const side of [0, 1, 2, 3]) {
        expect(Math.abs(coarse.box[side] - fine.box[side])).toBeLessThan(1.5)
      }
    }
    expect(bytes(await districtsOf('TX', true))).toBeLessThan(bytes(await districtsOf('TX')) / 2)
    // A state without them answers with the fine ones.
    expect(await districtsOf('RI', true)).toBe(await districtsOf('RI'))
  })
})

describe('the places', () => {
  it('are town areas with a fixed centre, each with its own address', () => {
    expect(PLACES.length).toBeGreaterThan(800)
    expect(PLACES.length).toBeLessThan(900)
    expect(new Set(PLACES.map(({ id }) => id)).size).toBe(PLACES.length)
    for (const place of PLACES) {
      expect(place.id).toMatch(/^[a-z0-9-]+$/)
      expect(isState(place.state)).toBe(true)
      expect(isDistrict(place.district)).toBe(true)
      expect(place.district.slice(0, 2)).toBe(place.state)
    }
    const asheville = placeById('asheville-nc')!
    expect(placeName(asheville)).toBe('Asheville, NC')
    expect(asheville.district).toBe('NC-11')
    // Its centre is in Asheville: the middle of its ZIP code areas there.
    expect(milesApart([asheville.lat, asheville.lon], pointOfZip('28801')!)).toBeLessThan(5)
    expect(placeById('nowhere')).toBeNull()
  })

  it('gives every ZIP code of a state a place by its first three digits, never one alone', () => {
    expect(placeOfZip('28801')?.id).toBe('asheville-nc')
    expect(placeOfZip('28806')?.id).toBe('asheville-nc')
    // Manhattan, Brooklyn and Queens are one town.
    expect(placeOfZip('10025')?.id).toBe('new-york-ny')
    expect(placeOfZip('11201')?.id).toBe('new-york-ny')
    // A region is named after the town with most of its people: Ann Arbor's, Boston's.
    expect(placeOfZip('48104')?.id).toBe('ann-arbor-mi')
    expect(placeOfZip('02139')?.id).toBe('boston-ma')
    // A ZIP code without an area of its own (the White House's) has its region's.
    expect(placeOfZip('20500')?.id).toBe('washington-dc')
    // Frankfort's region is one ZIP code area: it is counted with the nearest place.
    expect(placeOfZip('40601')?.name).not.toBe('Frankfort')
    // Every region of a state that lib/zip.ts knows has a place.
    for (const [prefix, state] of Object.entries(data.prefixes)) {
      if (isState(state)) expect(placeOfZip(`${prefix}01`), prefix).not.toBeNull()
    }
  })

  it('gives a ZIP code a place of its own state, also where its region’s town lies in the next', () => {
    // Texhoma, Texas, is in the region of Guymon, Oklahoma; Alta, Wyoming, in Idaho Falls's;
    // Fishers Island, New York, in Norwich, Connecticut's: each has the nearest place of its
    // own state, so that a state's towns hold its own members alone.
    expect(placeOfZip('73960')?.id).toBe('amarillo-tx')
    expect(placeOfZip('73942')?.id).toBe('guymon-ok')
    expect(placeOfZip('83414')?.id).toBe('jackson-wy')
    expect(placeOfZip('06390')?.id).toBe('riverhead-ny')
    // And so has every ZIP code area of the map.
    const elsewhere = Object.keys(centroids).filter((zip) => {
      const place = placeOfZip(zip)
      return place !== null && place.state !== stateOfZip(zip)
    })
    expect(elsewhere).toEqual([])
  })

  it('has no place off the map: a territory, a ZIP code of no region', () => {
    expect(placeOfZip('00907')).toBeNull()
    expect(placeOfZip('96799')).toBeNull()
    expect(placeOfZip('00000')).toBeNull()
    expect(spotOfZip('00907')).toBeNull()
    expect(districtOfZip('00907')).toBeNull()
  })

  it('finds the places within 30 miles of a spot, nearest first', () => {
    const near = placesWithin({ lat: 40.798, lon: -73.968 })
    expect(near[0].place.id).toBe('new-york-ny')
    expect(near.every(({ miles }) => miles <= 30)).toBe(true)
    expect(near.map(({ miles }) => miles)).toEqual(
      [...near.map(({ miles }) => miles)].sort((a, b) => a - b),
    )
    expect(near.map(({ place }) => place.id)).toContain('newark-nj')
    expect(near.map(({ place }) => place.id)).not.toContain('philadelphia-pa')
    expect(placesWithin({ lat: 40.798, lon: -73.968 }, 6).map(({ place }) => place.id)).toEqual([
      'new-york-ny',
    ])
  })
})

describe('a ZIP code’s district and spot', () => {
  it('is the district that holds its internal point', () => {
    expect(districtOfZip('28801')).toBe('NC-11')
    expect(districtOfZip('99501')).toBe('AK-AL')
    expect(districtOfZip('20002')).toBe('DC-AL')
    expect(districtOfZip('96813')).toBe('HI-1')
    expect(districtOfZip('10025')).toMatch(/^NY-1[23]$/)
    // Without an area of its own: its region's middle's.
    expect(districtOfZip('20500')).toBe('DC-AL')
  })

  it('is one of its own state, also where its area crosses a state line', () => {
    // Their internal points lie in Utah and in Tennessee.
    expect(districtOfZip('82930')).toBe('WY-AL')
    expect(districtOfZip('42223')).toBe('KY-1')
    for (const zip of Object.keys(centroids)) {
      if (placeOfZip(zip)) expect(districtOfZip(zip)!.slice(0, 2), zip).toBe(stateOfZip(zip))
    }
  })

  it('projects a ZIP code and an event’s coordinates into the frame', () => {
    const asheville = spotOfZip('28801')!
    expect(asheville.x).toBeCloseTo(742.99, 1)
    expect(asheville.y).toBeCloseTo(358.81, 1)
    // Union Square Park, as Luma gives it.
    const rally = spotAt(40.735823499999995, -73.9905215)
    expect([rally.x, rally.y]).toEqual([869.85, 215.17])
    expect(zipAt(40.735823499999995, -73.9905215)).toBe('10003')
    expect(zipAt(21.3069, -157.8583)).toMatch(/^968/)
    // Abroad: no ZIP code area within 100 miles.
    expect(zipAt(51.5, -0.12)).toBeNull()
  })

  it('finds an event’s venue in the ZIP code area its address names, else in the nearest', () => {
    // Union Square: the address's own ZIP code, which is also the nearest.
    const park = 'Union Square Park, 201 Park Ave S, New York, NY 10003'
    expect(zipOfVenue({ name: park, lat: 40.7358, lon: -73.9905 })).toBe('10003')
    // The Capitol's address names 20004; the nearest area's middle is the Capitol's own, 20515.
    const capitol = { lat: 38.8899, lon: -77.009 }
    expect(zipAt(capitol.lat, capitol.lon)).toBe('20515')
    expect(zipOfVenue({ name: 'United States Capitol, Washington, DC 20004', ...capitol })).toBe(
      '20004',
    )
    expect(zipOfVenue({ name: null, ...capitol })).toBe('20515')
    // Near a state line the nearest area can be the next state's: on State Line Avenue in
    // Texarkana, Arkansas, it is one of Texas. The address says which state it is.
    const line = { lat: 33.4012, lon: -94.042 }
    expect(stateOfZip(zipAt(line.lat, line.lon)!)).toBe('TX')
    const named = zipOfVenue({ name: '100 State Line Ave, Texarkana, AR 71854', ...line })
    expect([named, stateOfZip(named!)]).toEqual(['71854', 'AR'])
    // An address's ZIP code that lies elsewhere (a typo, another town's) counts for nothing.
    expect(zipOfVenue({ name: 'Somewhere, CA 94103', lat: 40.7358, lon: -73.9905 })).toBe('10003')
    // Off the map: abroad, and a territory, whatever its address names.
    const london = { name: 'Parliament Square, London SW1P 3JX, UK', lat: 51.5007, lon: -0.1246 }
    expect(zipOfVenue(london)).toBeNull()
    const sanJuan = { name: 'Plaza Colón, San Juan, PR 00901', lat: 18.4655, lon: -66.1057 }
    expect(zipOfVenue(sanJuan)).toBeNull()
  })

  it('stands a local group at its town’s point, else at its ZIP code’s town area, never at the ZIP code', () => {
    // Redwood City's ZIP codes are of Sunnyvale's town area, 14 miles away: the group stands in
    // Redwood City, in the district of that state's ZIP code nearest its point.
    const redwood = spotOfGroup('Redwood City, CA', '94061')!
    expect(redwood).toEqual({ spot: spotAt(37.515, -122.214), state: 'CA', district: 'CA-15' })
    expect(placeOfZip('94061')!.id).toBe('sunnyvale-ca')
    // A borough, a township, a place without its state, one of no state: the Census has no
    // town of that name, so the town area's centre, not 11215's own point.
    const york = placeById('new-york-ny')!
    const area = { lat: york.lat, lon: york.lon, x: york.x, y: york.y }
    for (const place of ['Brooklyn, NY', 'Brooklyn', 'Shelby Township, MI', 'Paris, FR', ', NY']) {
      expect(spotOfGroup(place, '11215'), place).toEqual({
        spot: area,
        state: 'NY',
        district: york.district,
      })
    }
    expect(spotOfZip('11215')).not.toEqual(area)
    // Neither: no place.
    expect(spotOfGroup('Brooklyn, NY', null)).toBeNull()
    expect(spotOfGroup('Brooklyn, NY', '00901')).toBeNull()
  })

  it('says a state’s time zone', () => {
    expect(timeZoneOf('NY')).toBe('America/New_York')
    expect(timeZoneOf('IL')).toBe('America/Chicago')
    expect(timeZoneOf('CA')).toBe('America/Los_Angeles')
    expect(timeZoneOf('HI')).toBe('Pacific/Honolulu')
    for (const state of Object.keys(STATES))
      expect(timeZoneOf(state)).toMatch(/^(America|Pacific)\//)
  })
})

describe('a path below /map', () => {
  const paths: [string, Selection][] = [
    ['/map', { kind: 'us' }],
    ['/map/ny', { kind: 'state', state: 'NY' }],
    ['/map/ny-12', { kind: 'district', district: 'NY-12' }],
    ['/map/ak-al', { kind: 'district', district: 'AK-AL' }],
    ['/map/you', { kind: 'you' }],
    ['/map/places/asheville-nc', { kind: 'place', id: 'asheville-nc' }],
    ['/map/groups/asheville', { kind: 'group', slug: 'asheville' }],
    ['/map/events/evt-7bHePD5a0jGCxex', { kind: 'event', id: 'evt-7bHePD5a0jGCxex' }],
  ]

  it.each(paths)('%s is a selection, and back', (path, selection) => {
    const parts = path.split('/').slice(2)
    expect(selectionAt(parts)).toEqual(selection)
    expect(mapPath(selection)).toBe(path)
  })

  it('is the US without parts', () => {
    expect(selectionAt()).toEqual({ kind: 'us' })
    expect(selectionAt(undefined)).toEqual({ kind: 'us' })
  })

  it.each([
    ['a state the map does not have', ['pr']],
    ['capitals', ['NY']],
    ['a district that is none', ['ny-27']],
    ['a place that is none', ['places', 'atlantis']],
    ['a name with other characters', ['groups', 'a b']],
    ['a name with a dot', ['events', 'evt.1']],
    ['a part too many', ['ny', 'more']],
    ['another list', ['people', 'x']],
    ['a list without a name', ['places']],
  ])('is nothing for %s', (_what, parts) => {
    expect(selectionAt(parts)).toBeNull()
  })

  it('is a page of the hub, so that signing in leads back to it', async () => {
    const { isHubPage } = await import('./links')
    for (const [path] of paths) expect(isHubPage(path), path).toBe(true)
    for (const { id } of PLACES) expect(isHubPage(`/map/places/${id}`), id).toBe(true)
  })
})

describe('the view of a selection', () => {
  const proportions = FRAME.width / FRAME.height
  const holds = (view: typeof US_VIEW, [x0, y0, x1, y1]: number[]) =>
    view.x <= x0 && view.y <= y0 && view.x + view.width >= x1 && view.y + view.height >= y1

  it('is the frame for the US', () => {
    expect(US_VIEW).toEqual({ x: 0, y: 0, width: 975, height: 610 })
    expect(zoomOf(US_VIEW)).toBe(1)
  })

  it('is a state’s bounds, with a margin, in the frame’s proportions', async () => {
    const { box } = await districtsOf('NY')
    const view = viewOf(box)
    expect(holds(view, box)).toBe(true)
    expect(view.width / view.height).toBeCloseTo(proportions, 1)
    // New York is less wide than the frame is: its height, with a margin of 8 in 100 of its
    // width above and below, fills the view.
    expect(view.height).toBeCloseTo(box[3] - box[1] + 0.16 * (box[2] - box[0]), 0)
    expect(zoomOf(view)).toBeGreaterThan(4)
    // Its neighbours reach into it, and are drawn; California does not.
    expect(inView(STATES.PA.box, view) && inView(STATES.VT.box, view)).toBe(true)
    expect(inView(STATES.CA.box, view)).toBe(false)
  })

  it('is a district’s bounds: a city’s district is zoomed far into', async () => {
    const { districts } = await districtsOf('NY')
    const view = viewOf(districts['NY-12'].box)
    expect(holds(view, districts['NY-12'].box)).toBe(true)
    expect(view.width / view.height).toBeCloseTo(proportions, 1)
    expect(zoomOf(view)).toBeGreaterThan(100)
  })

  it('is the bounds of a point’s 30-mile ring', () => {
    const ring = ringOf({ lat: 40.7128, lon: -74.006 })
    const view = viewOf(ring.box, 0.1)
    expect(holds(view, ring.box)).toBe(true)
    expect(view.width / view.height).toBeCloseTo(proportions, 1)
    // 60 miles and the margins fill its height: about 25 times the US's view.
    expect(view.height).toBeCloseTo((ring.box[3] - ring.box[1]) * 1.2, 0)
    expect(zoomOf(view)).toBeGreaterThan(24)
    expect(zoomOf(view)).toBeLessThan(27)
  })
})

describe('the 30-mile ring', () => {
  it('is a closed path around the spot, 60 miles across', () => {
    const spot = spotOfZip('10025')!
    const ring = ringOf(spot)
    expect(ring.d).toMatch(/^M[\d. -]+(L[\d. -]+){71}Z$/)
    expect([ring.x, ring.y]).toEqual([spot.x, spot.y])
    const [x0, y0, x1, y1] = ring.box
    expect((x0 + x1) / 2).toBeCloseTo(spot.x, 0)
    expect((y0 + y1) / 2).toBeCloseTo(spot.y, 0)
    // 0.328 units to the mile at this scale.
    expect(x1 - x0).toBeGreaterThan(19.2)
    expect(x1 - x0).toBeLessThan(20.2)
    expect(y1 - y0).toBeGreaterThan(19.2)
    expect(y1 - y0).toBeLessThan(20.2)
    // A place within 30 miles lies inside its bounds; Philadelphia, 80 miles off, outside.
    const newark = placeById('newark-nj')!
    expect(newark.x > x0 && newark.x < x1 && newark.y > y0 && newark.y < y1).toBe(true)
    const philadelphia = placeById('philadelphia-pa')!
    expect(philadelphia.y).toBeGreaterThan(y1)
    expect(ringOf(spot, 15).box[2] - ringOf(spot, 15).box[0]).toBeCloseTo((x1 - x0) / 2, 0)
  })
})

describe('sizes', () => {
  it('gives a dot an area proportional to its count', () => {
    // Today: the largest place has 14.
    expect(dotRadius(1, 14)).toBe(3.5)
    expect(dotRadius(4, 14)).toBe(7)
    expect(dotRadius(9, 14)).toBe(10.5)
    expect(dotRadius(4, 14) ** 2 / dotRadius(1, 14) ** 2).toBeCloseTo(4)
    // Later: the largest dot stays 18, and the others shrink with it, down to what can be seen.
    expect(dotRadius(400, 400)).toBe(18)
    expect(dotRadius(100, 400)).toBe(9)
    expect(dotRadius(1, 400)).toBe(1.75)
    expect(dotRadius(1, 0)).toBe(3.5)
  })

  it('knows how many people live in each state, and in a district its state’s share', () => {
    // The Census Bureau's Vintage 2025 estimates: the 50 states and DC sum to its United States.
    expect(Object.keys(POPULATION).sort()).toEqual(Object.keys(STATES).sort())
    expect(Object.values(POPULATION).reduce((sum, people) => sum + people, 0)).toBe(341_784_857)
    expect(residentsOf('NY')).toBe(20_002_427)
    expect(residentsOf('NY-12')).toBeCloseTo(20_002_427 / 26)
    expect(residentsOf('AK-AL')).toBe(residentsOf('AK'))
    const inDistricts = DISTRICTS.reduce((sum, code) => sum + residentsOf(code), 0)
    expect(inDistricts).toBeCloseTo(341_784_857, 0)
  })

  it('shades a share without steps, by its square root, on a scale that is fixed', () => {
    expect(SCALE).toEqual({ most: 50 })
    // Nobody: no shade. The scale's end is the darkest; more is as dark.
    expect(shadeOf(0)).toBeNull()
    expect([50, 400, 5000].map((share) => shadeOf(share))).toEqual([1, 1, 1])
    // Four times the share is twice as far up.
    expect(shadeOf(8)!).toBeCloseTo(2 * shadeOf(2)!)
    expect(shadeOf(12.5)).toBeCloseTo(0.5)
    // Every value has a shade of its own: no steps.
    const steps = new Set(Array.from({ length: 200 }, (_, at) => shadeOf(0.03 + at * 0.04)))
    expect(steps.size).toBe(200)
    // A state with a single member is shaded, the largest too, and darker with every member it
    // gains (Spec, The map, 4.2); so is a district.
    for (const code of [...Object.keys(STATES), 'CA-12', 'TX-7']) {
      const shades = [1, 2, 3, 4, 5].map((members) =>
        shadeOf((members / residentsOf(code)) * 1_000_000),
      )
      expect(shades[0], code).toBeGreaterThan(0)
      for (let more = 1; more < 5; more++) {
        expect(shades[more]!, code).toBeGreaterThan(shades[more - 1]!)
      }
    }
    // While PFP is small its numbers read light (Simon, 2026-11-30): the fullest area of that
    // day, DC with 2 members, is under a quarter of the way up, and a district is darkest from
    // its 39th member on.
    expect(shadeOf(2 / 0.693645)).toBeLessThan(0.25)
    expect(shadeOf((38 / residentsOf('NY-12')) * 1_000_000)).toBeLessThan(1)
    expect(shadeOf((39 / residentsOf('NY-12')) * 1_000_000)).toBe(1)
    expect(shadeFill(0)).toBe('color-mix(in srgb, var(--color-ink) 14%, var(--color-paper))')
    expect(shadeFill(1)).toBe('color-mix(in srgb, var(--color-ink) 86%, var(--color-paper))')
    expect([0.0499, 0.157, 1.44, 38.4, 1234].map(shareLabel)).toEqual([
      '0.05',
      '0.16',
      '1.4',
      '38',
      '1,200',
    ])
  })
})
