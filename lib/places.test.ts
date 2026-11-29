import { describe, expect, it } from 'vitest'
import { pointOfTown, townKey } from './places'
import { milesBetween, nearestZip, stateOfZip } from './zip'

describe('townKey', () => {
  it('runs a name’s words together, without accents, case or punctuation', () => {
    expect(townKey('Winston-Salem')).toBe(townKey('winston salem'))
    expect(townKey("Coeur d'Alene")).toBe(townKey('Coeur d Alene'))
    expect(townKey('Española')).toBe('espanola')
  })

  it('writes out what people write short', () => {
    expect(townKey('St. Louis')).toBe(townKey('Saint Louis'))
    expect(townKey('Ft Lauderdale')).toBe(townKey('Fort Lauderdale'))
    expect(townKey('Mt. Pleasant')).toBe(townKey('Mount Pleasant'))
    expect(townKey('Ste. Genevieve')).toBe(townKey('Sainte Genevieve'))
  })
})

describe('pointOfTown', () => {
  it('finds a town’s point by its name and state, without the Census’s word for its kind', () => {
    const asheville = pointOfTown('Asheville', 'NC')!
    // Downtown Asheville, a few hundred yards from Pack Square.
    expect(asheville[0]).toBeCloseTo(35.57, 1)
    expect(asheville[1]).toBeCloseTo(-82.55, 1)
    expect(pointOfTown('asheville', 'NC')).toEqual(asheville)
    // Of two places of one name in a state, the larger by land: Burbank, the city near Los
    // Angeles, not the CDP of the same name in San Jose.
    expect(pointOfTown('Burbank', 'CA')![0]).toBeCloseTo(34.2, 1)
    expect(pointOfTown('Asheville', 'SC')).toBeNull()
  })

  it('takes a town with its state, or with what the Census leaves out of its name', () => {
    expect(pointOfTown('Asheville, NC', 'NC')).toEqual(pointOfTown('Asheville', 'NC'))
    expect(pointOfTown('Asheville North Carolina', 'NC')).toEqual(pointOfTown('Asheville', 'NC'))
    expect(pointOfTown('New York City', 'NY')).toEqual(pointOfTown('New York', 'NY'))
    expect(pointOfTown('St. Louis', 'MO')).toEqual(pointOfTown('Saint Louis', 'MO'))
    // A name of the Census's own that people do not use: Urban Honolulu, Boise City.
    expect(pointOfTown('Honolulu', 'HI')).not.toBeNull()
    // A city one with its county goes by the city: Nashville-Davidson.
    expect(pointOfTown('Nashville', 'TN')).not.toBeNull()
  })

  it('puts whatever DC’s town is called at Washington', () => {
    const washington = pointOfTown('Washington', 'DC')
    expect(washington).not.toBeNull()
    for (const town of ['DC', 'D.C.', 'Washington, DC', 'Washington DC']) {
      expect(pointOfTown(town, 'DC')).toEqual(washington)
    }
  })

  it('finds no borough, township or state the Census has no place in', () => {
    expect(pointOfTown('Brooklyn', 'NY')).toBeNull()
    expect(pointOfTown('Cherry Hill', 'NJ')).toBeNull()
    expect(pointOfTown('Hagåtña', 'GU')).toBeNull()
    expect(pointOfTown('Asheville', 'XX')).toBeNull()
  })
})

describe('nearestZip', () => {
  it('gives the ZIP code of the state whose area’s middle lies nearest a point', () => {
    expect(nearestZip(pointOfTown('Asheville', 'NC')!, 'NC')).toBe('28801')
    expect(nearestZip(pointOfTown('Washington', 'DC')!, 'DC')).toBe('20001')
    // 28804, North Asheville, lies 3.5 miles from that middle.
    expect(milesBetween('28804', '28801')).toBeCloseTo(3.5, 1)
  })

  it('stays in the state, and gives none for a state without ZIP codes', () => {
    // The middle of Washington, DC, with Maryland's ZIP codes alone.
    expect(stateOfZip(nearestZip(pointOfTown('Washington', 'DC')!, 'MD')!)).toBe('MD')
    expect(nearestZip([35.57, -82.55], 'XX')).toBeNull()
  })
})
