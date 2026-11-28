// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { describe, expect, it } from 'vitest'
import {
  exampleEventDate,
  formatClock,
  formatDay,
  formatPickedDate,
  formatPickedTime,
  formatPickedTimeRange,
} from './eventText'

const now = new Date('2026-09-23T12:00:00Z')

describe('formatClock', () => {
  it('drops :00 and uses am/pm', () => {
    expect(formatClock(19, 0)).toBe('7pm')
    expect(formatClock(18, 30)).toBe('6:30pm')
    expect(formatClock(0, 5)).toBe('12:05am')
    expect(formatClock(12, 0)).toBe('12pm')
  })
})

describe('formatDay', () => {
  it('leaves out the year when it is this year, in American English', () => {
    expect(formatDay(new Date('2026-10-28T18:30:00Z'), 'America/New_York', now)).toBe(
      'Wednesday, October 28',
    )
  })

  it('adds the year when it is not this year', () => {
    expect(formatDay(new Date('2027-01-06T18:30:00Z'), 'America/New_York', now)).toBe(
      'Wednesday, January 6, 2027',
    )
  })

  it("uses the time zone's calendar day", () => {
    // 02:30 UTC on the 29th is still the 28th in New York.
    expect(formatDay(new Date('2026-09-29T02:30:00Z'), 'America/New_York', now)).toBe(
      'Monday, September 28',
    )
  })
})

describe('formatPickedTimeRange', () => {
  it('formats a start and end, or just the start', () => {
    expect(formatPickedTimeRange('18:30', '20:00')).toBe('6:30pm – 8pm')
    expect(formatPickedTimeRange('19:00', '')).toBe('7pm')
    expect(formatPickedTimeRange('', '20:00')).toBe('')
  })
})

describe('exampleEventDate', () => {
  it('is a Saturday at least two weeks away', () => {
    const date = exampleEventDate(now)
    expect(new Date(`${date}T12:00:00Z`).getUTCDay()).toBe(6)
    expect(date >= '2026-10-07').toBe(true)
    expect(date).toBe('2026-10-10')
  })
})

describe('date and time pickers', () => {
  it('formats a picked date without shifting the day', () => {
    expect(formatPickedDate('2026-10-28', now)).toBe('Wednesday, October 28')
    expect(formatPickedDate('', now)).toBe('')
  })

  it('formats a picked time', () => {
    expect(formatPickedTime('18:30')).toBe('6:30pm')
    expect(formatPickedTime('nope')).toBe('')
  })
})
