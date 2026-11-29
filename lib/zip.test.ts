import { describe, expect, it } from 'vitest'
import {
  isState,
  isZip,
  milesBetween,
  personMiles,
  placeOf,
  pointOfZip,
  stateName,
  stateOfZip,
  STATES_BY_NAME,
} from './zip'

describe('isZip', () => {
  it('accepts five digits and nothing else', () => {
    expect(isZip('52240')).toBe(true)
    expect(isZip('00501')).toBe(true)
    for (const not of ['', '5224', '522400', '5224a', '52240-1234', ' 52240']) {
      expect(isZip(not)).toBe(false)
    }
  })
})

describe('stateOfZip', () => {
  it('derives the state from the ZIP', () => {
    expect(stateOfZip('52240')).toBe('IA')
    expect(stateOfZip('10001')).toBe('NY')
    expect(stateOfZip('90210')).toBe('CA')
    expect(stateOfZip('99501')).toBe('AK')
    expect(stateOfZip('20001')).toBe('DC')
    expect(stateOfZip('00901')).toBe('PR')
  })

  it('knows the ZIP codes that lie in another state than their region', () => {
    // Fishers Island, New York, is served from Connecticut.
    expect(stateOfZip('06390')).toBe('NY')
    expect(stateOfZip('06320')).toBe('CT')
  })

  it('has no state for a region the Census lists nothing in', () => {
    expect(stateOfZip('00000')).toBeNull()
    expect(stateOfZip('09012')).toBeNull()
  })
})

describe('placeOf', () => {
  it('names the town of a ZIP code, with its state', () => {
    expect(placeOf({ zip: '28801', state: 'NC' })).toBe('Asheville, NC')
    // Where most of the area's people live, not most of its land (Woodfin): North Asheville.
    expect(placeOf({ zip: '28804', state: 'NC' })).toBe('Asheville, NC')
    // Without the Census's word for the kind of place, and as people say it.
    expect(placeOf({ zip: '83702', state: 'ID' })).toBe('Boise, ID')
    expect(placeOf({ zip: '37203', state: 'TN' })).toBe('Nashville, TN')
  })

  it('names the state alone where the ZIP code has no town, and nothing without either', () => {
    // A post office's boxes in Boston: no area of its own.
    expect(placeOf({ zip: '02101', state: 'MA' })).toBe('Massachusetts')
    expect(placeOf({ zip: null, state: null })).toBeNull()
  })
})

describe('stateName', () => {
  it('names a state by its code', () => {
    expect(stateName('MI')).toBe('Michigan')
    expect(stateName('DC')).toBe('Washington, DC')
    expect(stateName('PR')).toBe('Puerto Rico')
  })
})

describe('milesBetween', () => {
  it('measures from the middle of one ZIP code area to the middle of the other', () => {
    // Ann Arbor to Royal Oak, to Chicago's Loop and to Austin.
    expect(milesBetween('48104', '48067')).toBeCloseTo(33.5, 0)
    expect(milesBetween('48104', '60605')).toBeCloseTo(202, 0)
    expect(milesBetween('48104', '78701')).toBeCloseTo(1136, 0)
    expect(milesBetween('48104', '48104')).toBe(0)
    expect(milesBetween('60605', '48104')).toBe(milesBetween('48104', '60605'))
  })

  it('places a ZIP code without an area of its own where its region is', () => {
    // 10118 is the Empire State Building, 10001 the area around it.
    expect(milesBetween('10118', '10001')).toBeLessThan(5)
  })

  it('has no distance for a ZIP code in no region the Census knows', () => {
    expect(milesBetween('00000', '48104')).toBeNull()
    expect(milesBetween('48104', '')).toBeNull()
  })
})

describe('personMiles', () => {
  // The map's Spec, Access and privacy, 4.
  it('says how far a person lives from a point in steps of 5, never under 5', () => {
    const annArbor = pointOfZip('48104')
    // The same ZIP code, Royal Oak (33.5 miles), Chicago's Loop (202), Austin (1,136).
    expect(personMiles(annArbor, '48104')).toBe(5)
    expect(personMiles(annArbor, '48067')).toBe(35)
    expect(personMiles(annArbor, '60605')).toBe(200)
    expect(personMiles(annArbor, '78701')).toBe(1135)
    // From any point, not a ZIP code's alone: 2.4 miles are 5, 7.6 are 10.
    const [lat, lon] = annArbor!
    expect(personMiles([lat + 2.4 / 69.1, lon], '48104')).toBe(5)
    expect(personMiles([lat + 7.6 / 69.1, lon], '48104')).toBe(10)
    expect(personMiles([lat + 47 / 69.1, lon], '48104')).toBe(45)
  })

  it('is the same from two ZIP codes that lie within a step of each other', () => {
    // 10025 and 10027, a mile apart in Manhattan: both are 5 miles from Midtown.
    expect(personMiles(pointOfZip('10025'), '10001')).toBe(5)
    expect(personMiles(pointOfZip('10027'), '10001')).toBe(5)
  })

  it('has none where the point or the ZIP code is not known', () => {
    expect(personMiles(null, '48104')).toBeNull()
    expect(personMiles(pointOfZip('48104'), null)).toBeNull()
    expect(personMiles(pointOfZip('48104'), '00000')).toBeNull()
  })
})

describe('isState', () => {
  it('knows the states, DC and the territories by their codes, and nothing else', () => {
    for (const code of ['NC', 'DC', 'PR', 'GU']) expect(isState(code)).toBe(true)
    for (const not of ['', 'nc', 'XX', 'North Carolina', 'toString'])
      expect(isState(not)).toBe(false)
    // What the form of a new local group offers, by name.
    expect(STATES_BY_NAME).toHaveLength(56)
    expect(STATES_BY_NAME[0]).toEqual(['AL', 'Alabama'])
  })
})
