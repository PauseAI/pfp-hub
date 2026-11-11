import { afterEach, describe, expect, it, vi } from 'vitest'
import { allow } from './rate-limit'

const twoAMinute = { limit: 2, windowMs: 60_000 }

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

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

  it('gives every bucket its own room: a flood in one takes none from another', () => {
    const twoAnHour = { limit: 2, windowMs: 3_600_000 }
    allow('test', 'counted', twoAnHour)
    allow('test', 'counted', twoAnHour)

    // More callers than a bucket remembers.
    for (let n = 0; n < 50_010; n++) allow('flood', `key${n}`, twoAMinute)

    expect(allow('test', 'new', twoAMinute)).toBe(true)
    expect(allow('test', 'counted', twoAnHour)).toBe(false)
  })

  it('forgets the caller quiet longest when a bucket is full, and refuses nobody for it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const oneADay = { limit: 1, windowMs: 86_400_000 }
    allow('test', 'quiet', oneADay)
    allow('test', 'busy', oneADay)

    // As many other callers as the bucket remembers, each let in; `busy` asks again midway.
    const flood = (from: number) =>
      Array.from({ length: 25_000 }, (_, n) => allow('test', `key${from + n}`, oneADay))
    expect(flood(0).every(Boolean)).toBe(true)
    expect(warn).not.toHaveBeenCalled()
    expect(allow('test', 'busy', oneADay)).toBe(false)
    expect(flood(25_000).every(Boolean)).toBe(true)

    expect(allow('test', 'busy', oneADay)).toBe(false)
    expect(allow('test', 'quiet', oneADay)).toBe(true)
    expect(warn.mock.calls).toEqual([
      ['[rate-limit] test is full: it forgets callers whose counts still run'],
    ])
  })
})
