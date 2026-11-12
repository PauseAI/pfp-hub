import { describe, expect, it } from 'vitest'
import { closesOn, dateOfDay, dayOfDate, hubToday, isDay, phaseOf, type Round } from './days'

describe('hubToday', () => {
  it('is the day in Pacific time', () => {
    expect(hubToday(new Date('2026-11-15T07:59:00Z'))).toBe('2026-11-14')
    expect(hubToday(new Date('2026-11-15T08:00:00Z'))).toBe('2026-11-15')
  })
})

describe('isDay', () => {
  it('takes a day of the calendar, and nothing else', () => {
    expect(isDay('2026-11-12')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
    for (const value of ['', '2026-02-30', '2026-13-01', '2026-11-1', 'Nov 12', '2026-11-12x']) {
      expect(isDay(value)).toBe(false)
    }
  })
})

describe('dayOfDate and dateOfDay', () => {
  it('turn a DATE as Prisma reads it into a day and back', () => {
    expect(dayOfDate(new Date('2026-11-12T00:00:00Z'))).toBe('2026-11-12')
    expect(dateOfDay('2026-11-12')).toEqual(new Date('2026-11-12T00:00:00Z'))
    expect(dayOfDate(null)).toBeNull()
    expect(dateOfDay(null)).toBeNull()
  })
})

describe('phaseOf', () => {
  const round = (days: Partial<Round>): Round => ({
    firstDay: null,
    lastDay: null,
    applyBy: null,
    ...days,
  })
  const today = '2026-11-12'

  it('takes applications through the apply-by day, else through the first day', () => {
    expect(closesOn(round({ firstDay: '2026-11-20', applyBy: '2026-11-15' }))).toBe('2026-11-15')
    expect(closesOn(round({ firstDay: '2026-11-20' }))).toBe('2026-11-20')
    expect(phaseOf(round({ applyBy: today, firstDay: '2026-11-01' }), today)).toBe('open')
    expect(phaseOf(round({ applyBy: '2026-11-11', firstDay: '2026-11-20' }), today)).toBe('closed')
    expect(phaseOf(round({ firstDay: today }), today)).toBe('open')
    expect(phaseOf(round({ firstDay: '2026-11-11' }), today)).toBe('closed')
  })

  it('has ended after the last day, the day itself included', () => {
    expect(phaseOf(round({ lastDay: today }), today)).toBe('open')
    expect(phaseOf(round({ firstDay: '2026-11-01', lastDay: today }), today)).toBe('closed')
    expect(phaseOf(round({ lastDay: '2026-11-11' }), today)).toBe('past')
    // Past whatever the apply-by day says.
    expect(phaseOf(round({ lastDay: '2026-11-11', applyBy: '2026-12-01' }), today)).toBe('past')
  })

  it('keeps a stream without days open for good', () => {
    expect(phaseOf(round({}), today)).toBe('open')
    expect(phaseOf(round({ lastDay: '2027-01-01' }), today)).toBe('open')
  })
})
