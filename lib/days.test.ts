import { describe, expect, it } from 'vitest'
import {
  dateOfDay,
  dayOfDate,
  hasPassed,
  hubToday,
  isDay,
  lastDigestDay,
  nextEventOf,
} from './days'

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

describe('event days', () => {
  const today = '2026-11-23'
  const event = (day: string | null) => ({ isEvent: true, day })

  it('has an event pass after its day, the day itself included', () => {
    expect(hasPassed(event('2026-11-22'), today)).toBe(true)
    expect(hasPassed(event(today), today)).toBe(false)
    expect(hasPassed(event(null), today)).toBe(false)
    // A day left on a step that is no event counts for nothing.
    expect(hasPassed({ isEvent: false, day: '2026-11-22' }, today)).toBe(false)
  })

  it('takes the nearest event day that has not passed as the next event', () => {
    const steps = [event('2026-12-03'), event('2026-11-22'), event(today), event(null)]
    expect(nextEventOf(steps, today)).toBe(today)
    expect(nextEventOf(steps.slice(0, 2), today)).toBe('2026-12-03')
    expect(
      nextEventOf([event('2026-11-22'), { isEvent: false, day: '2026-11-30' }], today),
    ).toBeNull()
    expect(nextEventOf([], today)).toBeNull()
  })
})

describe('lastDigestDay', () => {
  const eastern = 'America/New_York'
  const pacific = 'America/Los_Angeles'
  const at = (iso: string, zone: string, monthly = false) =>
    lastDigestDay(new Date(iso), zone, monthly)

  it('is the last Monday whose 8 in the morning has passed, by the reader’s clock', () => {
    // Monday 2026-12-14: 8 Eastern is 13:00 UTC, and 8 Pacific 16:00.
    expect(at('2026-12-14T12:59:00Z', eastern)).toBe('2026-12-07')
    expect(at('2026-12-14T13:00:00Z', eastern)).toBe('2026-12-14')
    expect(at('2026-12-14T13:00:00Z', pacific)).toBe('2026-12-07')
    expect(at('2026-12-14T16:00:00Z', pacific)).toBe('2026-12-14')
    // Through the Sunday after it.
    expect(at('2026-12-21T04:00:00Z', eastern)).toBe('2026-12-14')
    expect(at('2026-12-20T23:00:00Z', pacific)).toBe('2026-12-14')
  })

  it('is the first Monday of a month, monthly', () => {
    // 2026-12-07 is December's first Monday, 2027-01-04 January's.
    expect(at('2026-12-07T12:59:00Z', eastern, true)).toBe('2026-11-02')
    expect(at('2026-12-07T13:00:00Z', eastern, true)).toBe('2026-12-07')
    expect(at('2026-12-31T20:00:00Z', eastern, true)).toBe('2026-12-07')
    expect(at('2027-01-04T12:00:00Z', eastern, true)).toBe('2026-12-07')
    expect(at('2027-01-04T13:00:00Z', eastern, true)).toBe('2027-01-04')
    // A month that begins on a Monday, in summer time: June 2026, whose 8 Eastern is 12:00 UTC.
    expect(at('2026-06-01T11:59:00Z', eastern, true)).toBe('2026-05-04')
    expect(at('2026-06-01T11:59:00Z', eastern)).toBe('2026-05-25')
    expect(at('2026-06-01T12:00:00Z', eastern, true)).toBe('2026-06-01')
  })

  it('holds across a change of the clock', () => {
    // Daylight saving time ends on Sunday 2026-11-01: 8 Eastern on Monday 2026-11-02 is 13:00 UTC.
    expect(at('2026-11-02T12:59:00Z', eastern)).toBe('2026-10-26')
    expect(at('2026-11-02T13:00:00Z', eastern)).toBe('2026-11-02')
  })
})
