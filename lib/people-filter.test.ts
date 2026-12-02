import { describe, expect, it } from 'vitest'
import { filterOf, filterQuery, filters, passes, SHOWN, shownOf } from './people-filter'

// The map's people as the address asks for them (the vault's task "add a events and groups
// map", Spec, People, 3 and 4).

describe('the people’s filters', () => {
  it('are read from the address: interests that there are, in the page’s order, and the hours', () => {
    expect(filterOf({})).toEqual({ interests: [], least: 'any', name: '' })
    expect(filterOf({ interests: 'writing', hours: 'from_5_to_10', name: ' Jane D. ' })).toEqual({
      interests: ['writing'],
      least: 'from_5_to_10',
      name: 'Jane D.',
    })
    expect(filterOf({ interests: ['design', 'nothing', 'writing'] }).interests).toEqual([
      'writing',
      'design',
    ])
    // What is none of them counts for nothing: "any" is what the form sends for no filter.
    expect(filterOf({ hours: 'any' }).least).toBe('any')
    expect(filterOf({ hours: 'under_1' }).least).toBe('any')
    expect(filterOf({ hours: ['over_10', 'over_10'] }).least).toBe('any')
    expect(filterOf({ name: ['Jane', 'Doe'] }).name).toBe('')
  })

  it('leave whoever has every interest picked, at least the hours, and the name in any part of theirs', () => {
    const ida = { name: 'Ida I.', interests: ['design', 'writing'], hours: 'from_5_to_10' as const }
    expect(passes(ida, filterOf({}))).toBe(true)
    expect(passes(ida, filterOf({ interests: ['design', 'writing'] }))).toBe(true)
    expect(passes(ida, filterOf({ interests: ['design', 'video'] }))).toBe(false)
    expect(passes(ida, filterOf({ hours: 'from_2_to_5' }))).toBe(true)
    expect(passes(ida, filterOf({ hours: 'from_5_to_10' }))).toBe(true)
    expect(passes(ida, filterOf({ hours: 'over_10' }))).toBe(false)
    // Whoever named no hours passes no filter of hours.
    const nobody = { name: 'Ned N.', interests: [], hours: null }
    expect(passes(nobody, filterOf({ hours: 'from_2_to_5' }))).toBe(false)
    expect(passes(nobody, filterOf({}))).toBe(true)
    // The name as the reader reads it, any part of it, capitals aside.
    for (const name of ['Ida I.', 'ida', 'DA I', 'i.', '  ']) {
      expect(passes(ida, filterOf({ name }))).toBe(true)
    }
    for (const name of ['Idaho', 'Ida Ingram', 'I. Ida']) {
      expect(passes(ida, filterOf({ name }))).toBe(false)
    }
    expect(passes(ida, filterOf({ name: 'ida', interests: 'video' }))).toBe(false)
  })

  it('ride in the address as they were read, and say whether they leave anybody out', () => {
    const filter = filterOf({ interests: ['writing', 'design'], hours: 'over_10', name: 'ida' })
    expect(filterQuery(filter)).toEqual([
      ['interests', 'writing'],
      ['interests', 'design'],
      ['hours', 'over_10'],
      ['name', 'ida'],
    ])
    expect(filters(filter)).toBe(true)
    expect(filters(filterOf({ name: 'ida' }))).toBe(true)
    expect(filterQuery(filterOf({}))).toEqual([])
    expect(filters(filterOf({ hours: 'any', name: ' ' }))).toBe(false)
  })
})

describe('how many people a list shows', () => {
  it('is the first 8, and what the address asks for beyond them, never more than 508', () => {
    expect(SHOWN).toEqual({ first: 8, more: 50, most: 508 })
    expect(shownOf({})).toBe(8)
    expect(shownOf({ people: '58' })).toBe(58)
    expect(shownOf({ people: '108' })).toBe(108)
    expect(shownOf({ people: '3' })).toBe(8)
    expect(shownOf({ people: '509' })).toBe(508)
    expect(shownOf({ people: '999999' })).toBe(508)
    // Never everyone at once: "all", which the page's first version had, is the first 8.
    for (const people of ['all', '-58', '5e9', '1'.repeat(40), '']) {
      expect(shownOf({ people })).toBe(8)
    }
    expect(shownOf({ people: ['58', '108'] })).toBe(8)
  })
})
