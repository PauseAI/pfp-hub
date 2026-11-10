import { afterEach, describe, expect, it, vi } from 'vitest'
import { allow } from './rate-limit'

const twoAMinute = { limit: 2, windowMs: 60_000 }

afterEach(() => vi.useRealTimers())

describe('allow', () => {
  it('lets a key through until it has used up its limit', () => {
    expect(allow('test', 'a', twoAMinute)).toBe(true)
    expect(allow('test', 'a', twoAMinute)).toBe(true)
    expect(allow('test', 'a', twoAMinute)).toBe(false)
  })

  it('counts every key and every bucket on its own', () => {
    allow('test', 'a', twoAMinute)
    allow('test', 'a', twoAMinute)
    expect(allow('test', 'b', twoAMinute)).toBe(true)
    expect(allow('other', 'a', twoAMinute)).toBe(true)
  })

  it('lets the key through again once the window has passed', () => {
    vi.useFakeTimers()
    allow('test', 'a', twoAMinute)
    allow('test', 'a', twoAMinute)
    vi.advanceTimersByTime(59_000)
    expect(allow('test', 'a', twoAMinute)).toBe(false)
    vi.advanceTimersByTime(2_000)
    expect(allow('test', 'a', twoAMinute)).toBe(true)
  })

  it('does not let refused requests extend the wait', () => {
    vi.useFakeTimers()
    allow('test', 'a', twoAMinute)
    allow('test', 'a', twoAMinute)
    vi.advanceTimersByTime(30_000)
    expect(allow('test', 'a', twoAMinute)).toBe(false)
    vi.advanceTimersByTime(31_000)
    expect(allow('test', 'a', twoAMinute)).toBe(true)
  })

  it('cannot be made to forget a count by a flood of other keys', () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const twoAnHour = { limit: 2, windowMs: 3_600_000 }
    allow('test', 'counted', twoAnHour)
    allow('test', 'counted', twoAnHour)

    // More keys than the store holds: the ones it has no room for are refused.
    const flood = Array.from({ length: 50_010 }, (_, n) => allow('flood', `key${n}`, twoAMinute))
    expect(flood.filter(Boolean)).toHaveLength(49_999)
    expect(allow('test', 'new', twoAMinute)).toBe(false)

    // Once their window has passed, the flood's counters make room; the count that was still
    // running when the flood came is still there.
    vi.advanceTimersByTime(61_000)
    expect(allow('test', 'new', twoAMinute)).toBe(true)
    expect(allow('test', 'counted', twoAnHour)).toBe(false)
  })
})
