import { describe, expect, it } from 'vitest'
import { dateOfDay, dayOfDate, hubToday, isDay } from './days'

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
