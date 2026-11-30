import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BEAT,
  changedSince,
  connection,
  endAll,
  gone,
  HELD_AT_MOST,
  heldOpen,
  LIFETIME,
  listen,
  resetLive,
  signal,
} from './live'

// The signal (the vault's project ",implement messaging in the hub", Spec 24): who hears that
// something changed, what a connection says, and what the hub lets go of.

const decoder = new TextDecoder()

/** What a connection has said so far that nobody read yet, word by word. */
async function said(reader: ReadableStreamDefaultReader<Uint8Array>, words: number) {
  const heard: string[] = []
  while (heard.length < words) {
    const { value, done } = await reader.read()
    if (done) return [...heard, 'END']
    heard.push(...decoder.decode(value).split('\n\n').filter(Boolean))
  }
  return heard
}

const CHANGED = 'event: changed\ndata:'
const BEATS = 'event: beat\ndata:'
const GONE = 'event: gone\ndata:'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z') })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  resetLive()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the signal: who hears that something changed', () => {
  it('tells whoever listens for a topic, at once, and nobody else', () => {
    const heard: string[] = []
    const stopA = listen('ann', ['one', 'two'], () => heard.push('ann'))
    listen('bob', ['two'], () => heard.push('bob'))
    signal('one')
    expect(heard).toEqual(['ann'])
    signal('two')
    expect(heard).toEqual(['ann', 'ann', 'bob'])
    signal('three')
    stopA?.()
    signal('one')
    signal('two')
    expect(heard).toEqual(['ann', 'ann', 'bob', 'bob'])
  })

  it('goes on to the others when one of them can no longer be told', () => {
    const heard: string[] = []
    listen('ann', ['one'], () => {
      throw new Error('gone')
    })
    listen('bob', ['one'], () => heard.push('bob'))
    expect(() => signal('one')).not.toThrow()
    expect(heard).toEqual(['bob'])
  })

  it('knows what changed since a moment, and says yes where it cannot know', () => {
    const began = Date.now()
    vi.advanceTimersByTime(1000)
    const rendered = Date.now()
    expect(changedSince(['one', 'two'], rendered)).toBe(false)
    vi.advanceTimersByTime(1000)
    signal('two')
    expect(changedSince(['one', 'two'], rendered)).toBe(true)
    expect(changedSince(['one'], rendered)).toBe(false)
    expect(changedSince([], rendered)).toBe(false)
    // Rendered after the change: nothing since.
    vi.advanceTimersByTime(1)
    expect(changedSince(['two'], Date.now())).toBe(false)
    // A page of before this process began (a deploy), or one that names no moment.
    expect(changedSince(['one'], began - 1)).toBe(true)
    expect(changedSince([], 0)).toBe(true)
  })

  it('holds so many connections of one person and no more, and counts what it lets go of', () => {
    const stops = Array.from({ length: HELD_AT_MOST }, () => listen('ann', ['one'], () => {}))
    expect(stops.every(Boolean)).toBe(true)
    expect(listen('ann', ['one'], () => {})).toBeNull()
    expect(listen('bob', ['one'], () => {})).not.toBeNull()
    expect(heldOpen()).toBe(HELD_AT_MOST + 1)
    stops[0]?.()
    expect(heldOpen()).toBe(HELD_AT_MOST)
    expect(listen('ann', ['one'], () => {})).not.toBeNull()
  })
})

describe('the signal: what a connection says', () => {
  it('answers as server-sent events that nothing compresses or keeps back', () => {
    const answer = connection('ann', ['one'], Date.now(), new AbortController().signal)
    expect(answer.headers.get('content-type')).toBe('text/event-stream; charset=utf-8')
    expect(answer.headers.get('cache-control')).toBe('no-cache, no-transform')
  })

  it('says first whether anything changed since the page was rendered, then each change', async () => {
    const rendered = Date.now()
    vi.advanceTimersByTime(500)
    const quiet = connection('ann', ['one'], rendered, new AbortController().signal)
    const reader = quiet.body!.getReader()
    expect(await said(reader, 1)).toEqual([BEATS])
    signal('one')
    signal('two')
    signal('one')
    expect(await said(reader, 2)).toEqual([CHANGED, CHANGED])
    // A page that was rendered before that change hears of it as it connects.
    const late = connection('bob', ['one'], rendered, new AbortController().signal)
    expect(await said(late.body!.getReader(), 1)).toEqual([CHANGED])
  })

  it('says that it is there every twenty seconds, and ends when its time is up', async () => {
    const answer = connection('ann', ['one'], Date.now(), new AbortController().signal)
    const reader = answer.body!.getReader()
    expect(await said(reader, 1)).toEqual([BEATS])
    vi.advanceTimersByTime(BEAT * 2)
    expect(await said(reader, 2)).toEqual([BEATS, BEATS])
    expect(heldOpen()).toBe(1)
    vi.advanceTimersByTime(LIFETIME)
    const rest = await said(reader, Infinity)
    expect(rest.at(-1)).toBe('END')
    expect(heldOpen()).toBe(0)
    expect(console.log).toHaveBeenCalledWith(
      `[live] closed after ${LIFETIME / 1000} s: its time was up; 0 open`,
    )
    // Nobody is told any more.
    signal('one')
  })

  it('lets go of a connection whose browser went, by either way it hears of that', async () => {
    const left = new AbortController()
    const answer = connection('ann', ['one'], Date.now(), left.signal)
    const other = connection('ann', ['one'], Date.now(), new AbortController().signal)
    expect(heldOpen()).toBe(2)
    left.abort()
    expect(heldOpen()).toBe(1)
    expect((await said(answer.body!.getReader(), Infinity)).at(-1)).toBe('END')
    await other.body!.cancel()
    expect(heldOpen()).toBe(0)
    expect(console.log).toHaveBeenLastCalledWith(
      '[live] closed after 0 s: the browser went; 0 open',
    )
  })

  it('says gone to whoever gets no signal, and nothing to one connection too many, which ends at once', async () => {
    expect(await gone().text()).toBe(`${GONE}\n\n`)
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (let held = 0; held < HELD_AT_MOST; held++) {
      connection('ann', ['one'], Date.now(), new AbortController().signal)
    }
    const refused = connection('ann', ['one'], Date.now(), new AbortController().signal)
    expect(await refused.text()).toBe('')
    expect(warned).toHaveBeenCalledWith('[live] refused: one person holds too many open')
    expect(heldOpen()).toBe(HELD_AT_MOST)
    // Somebody else is not held back by it.
    const other = connection('bob', ['one'], Date.now(), new AbortController().signal)
    expect(await said(other.body!.getReader(), 1)).toEqual([BEATS])
  })

  it('lets go of every connection at once when the hub is told to stop', async () => {
    const answers = ['ann', 'ann', 'bob'].map((person) =>
      connection(person, ['one'], Date.now(), new AbortController().signal),
    )
    expect(heldOpen()).toBe(3)
    endAll('the hub stops')
    expect(heldOpen()).toBe(0)
    for (const answer of answers) {
      expect(await said(answer.body!.getReader(), Infinity)).toEqual([BEATS, 'END'])
    }
    expect(console.log).toHaveBeenLastCalledWith('[live] closed after 0 s: the hub stops; 0 open')
    // Nothing is left to end, or to tell.
    endAll('the hub stops')
    signal('one')
    expect(console.log).toHaveBeenCalledTimes(3)
  })

  it('lets a connection go well inside the fifteen minutes a proxy gives a response', () => {
    expect(LIFETIME).toBeLessThanOrEqual(12 * 60_000)
    expect(BEAT).toBeLessThanOrEqual(30_000)
  })
})
