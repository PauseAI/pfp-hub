import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetEvents, listEvents, parseCalendar, upcoming } from './luma'

// Our events from the Luma calendar's iCalendar feed (Spec, Events), on the fixture: the feed
// as it was on 2026-11-29, without its hosts' names.

const FIXTURE = readFileSync('lib/luma-fixture.ics', 'utf8')
const NOV_29 = new Date('2026-11-29T12:00:00Z')

describe('the feed, read', () => {
  const events = parseCalendar(FIXTURE)

  it('has every event, with its id, title, start and its page at Luma', () => {
    expect(events).toHaveLength(16)
    const rally = events.find(({ id }) => id === 'evt-7bHePD5a0jGCxex')!
    expect(rally.title).toBe('Rally to ban RSI - New York')
    expect(rally.start.toISOString()).toBe('2026-12-05T17:00:00.000Z')
    expect(rally.end?.toISOString()).toBe('2026-12-05T19:00:00.000Z')
    expect(rally.url).toBe('https://luma.com/glxgrkzb')
    for (const { id, url } of events) {
      expect(id).toMatch(/^(evt|calev)-[A-Za-z0-9]+$/)
      expect(url).toMatch(/^https:\/\/luma\.com\//)
    }
  })

  it('is in person where it has coordinates, with its venue, and online without', () => {
    const rally = events.find(({ id }) => id === 'evt-7bHePD5a0jGCxex')!
    expect(rally.venue).toEqual({
      name: 'Union Square Park, 201 Park Ave S, New York, NY 10003',
      lat: 40.735823499999995,
      lon: -73.9905215,
    })
    const capitol = events.find(({ id }) => id === 'evt-jWZWY9w5JPHRVBe')!
    expect(capitol.venue?.name).toBe('United States Capitol, Washington, DC 20004')
    const workshop = events.find(({ id }) => id === 'evt-PfLeA15ioPkoBdl')!
    expect(workshop.venue).toBeNull()
    expect(workshop.url).toBe('https://luma.com/y8yjx1a8')
    expect(events.filter(({ venue }) => venue)).toHaveLength(6)
    // Another site's event on our calendar: coordinates, and no venue in words.
    const march = events.find(({ title }) => title === 'March for an AI Treaty: New York')!
    expect(march.venue).toEqual({ name: null, lat: 40.7624284, lon: -73.973794 })
    expect(march.url).toBe('https://luma.com/pfp')
  })

  it('unfolds long lines and reads escaped text', () => {
    // The fixture folds this location across two lines.
    const march = events.find(({ title }) => title === 'March for an AI Treaty: DC')!
    expect(march.venue?.name).toBe(
      'Pennsylvania Avenue Northwest & 3rd Street Northwest, Pennsylvania Ave NW & 3rd St NW, Washington, DC 20004',
    )
    const [event] = parseCalendar(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'DTSTART;VALUE=DATE:20270104',
        'UID:evt-abc@events.lu.ma',
        'SUMMARY:Tea\\, talk\; and a long ti',
        ' tle',
        'DESCRIPTION:See https://example.org/elsewhere\\n\\nAddress:\\nTown Hall\\nAshev',
        '\tille\\, NC\\nUnited States\\n\\nBring a friend',
        'LOCATION:https://example.org/elsewhere',
        'GEO:35.595;-82.558',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    )
    expect(event.title).toBe('Tea, talk; and a long title')
    expect(event.start.toISOString()).toBe('2027-01-04T00:00:00.000Z')
    expect(event.end).toBeNull()
    // Its page is Luma's by its id: the feed names no page of Luma's, and none else is linked.
    expect(event.url).toBe('https://luma.com/event/evt-abc')
    expect(event.venue).toEqual({ name: 'Town Hall, Asheville, NC', lat: 35.595, lon: -82.558 })
  })

  it('leaves out what is no event: no id, no title, no start, an id of other characters', () => {
    const event = (lines: string[]) =>
      ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\n')
    const whole = ['DTSTART:20270104T180000Z', 'UID:evt-1@events.lu.ma', 'SUMMARY:A talk']
    expect(parseCalendar(event(whole))).toHaveLength(1)
    for (const missing of [0, 1, 2]) {
      expect(parseCalendar(event(whole.filter((_, index) => index !== missing)))).toEqual([])
    }
    expect(parseCalendar(event([whole[0], 'UID:../evil@x', whole[2]]))).toEqual([])
    expect(parseCalendar(event(['DTSTART:soon', whole[1], whole[2]]))).toEqual([])
    expect(parseCalendar('not a calendar')).toEqual([])
    // Coordinates that are none: online.
    expect(parseCalendar(event([...whole, 'GEO:north;west']))[0].venue).toBeNull()
  })

  it('leaves out a cancelled event', () => {
    const event = (id: string, ...more: string[]) =>
      ['BEGIN:VEVENT', 'DTSTART:20270104T180000Z', `UID:${id}@events.lu.ma`, 'SUMMARY:A talk']
        .concat(more, 'END:VEVENT')
        .join('\n')
    const feed = [
      'BEGIN:VCALENDAR',
      event('evt-1', 'STATUS:TENTATIVE'),
      event('evt-2', 'STATUS:CANCELLED'),
      event('evt-3', 'STATUS:CONFIRMED'),
      event('evt-4', 'STATUS:cancelled '),
      event('evt-5'),
      'END:VCALENDAR',
    ].join('\n')
    expect(parseCalendar(feed).map(({ id }) => id)).toEqual(['evt-1', 'evt-3', 'evt-5'])
    // Luma writes TENTATIVE on every event of the feed of 2026-11-29.
    expect(FIXTURE.match(/^STATUS:.*$/gm)).toEqual(Array(16).fill('STATUS:TENTATIVE'))
  })

  it('has nobody’s name: the fixture is the feed without its hosts', () => {
    expect(FIXTURE).not.toMatch(/ORGANIZER|Hosted by|MAILTO/i)
  })
})

describe('upcoming', () => {
  it('is what is not over, soonest first', () => {
    const ahead = upcoming(parseCalendar(FIXTURE), NOV_29)
    expect(ahead.map(({ title }) => title)).toEqual([
      'December Workshop: Meet your members of Congress!',
      'Rally to ban RSI - New York',
      'Rally to Ban Recursive Self-Improvement',
    ])
    // An event is ahead until it ends.
    const during = new Date('2026-12-05T18:00:00Z')
    expect(upcoming(parseCalendar(FIXTURE), during).map(({ id }) => id)).toEqual([
      'evt-7bHePD5a0jGCxex',
      'evt-jWZWY9w5JPHRVBe',
    ])
    expect(upcoming(parseCalendar(FIXTURE), new Date('2026-12-10T00:00:00Z'))).toEqual([])
  })
})

describe('the events of the page', () => {
  const answer = (text: string, ok = true) =>
    vi.fn(
      async (_address: string | URL | Request) =>
        ({ ok, status: ok ? 200 : 503, text: async () => text }) as Response,
    )
  let log: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    forgetEvents()
    log = vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    delete process.env.LUMA_CALENDAR_ICS
    vi.unstubAllEnvs()
    log.mockRestore()
  })

  it('are the fixture’s without the calendar’s address: no service is asked', async () => {
    const feed = answer(FIXTURE)
    const events = await listEvents(NOV_29, feed)
    expect(events).toHaveLength(3)
    expect(feed).not.toHaveBeenCalled()
  })

  it('are the fixture’s as many days later as the fixture is old: a local run always has them', async () => {
    const [first] = await listEvents(NOV_29)
    expect(first.start.toISOString()).toBe('2026-12-04T01:00:00.000Z')
    // 100 days and some hours on: each event 100 days later, to the hour.
    const later = await listEvents(new Date('2027-03-09T20:00:00Z'))
    expect(later).toHaveLength(3)
    expect(later.map(({ start }) => start.toISOString())).toEqual([
      '2027-03-14T01:00:00.000Z',
      '2027-03-15T17:00:00.000Z',
      '2027-03-19T17:00:00.000Z',
    ])
    expect(later[1].end?.toISOString()).toBe('2027-03-15T19:00:00.000Z')
    // Before the fixture's day (a test that pins an earlier one): as they are.
    const before = await listEvents(new Date('2026-11-01T00:00:00Z'))
    expect(before.find(({ id }) => id === first.id)?.start).toEqual(first.start)
  })

  it('are none in production without the calendar’s address, and no service is asked', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const feed = answer(FIXTURE)
    expect(await listEvents(NOV_29, feed)).toEqual([])
    expect(feed).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
  })

  it('are the fixture’s in production too where the address is `fixture`: the walkthrough against a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    process.env.LUMA_CALENDAR_ICS = 'fixture'
    const feed = answer(FIXTURE)
    expect(await listEvents(NOV_29, feed)).toHaveLength(3)
    expect(feed).not.toHaveBeenCalled()
  })

  it('are read from the calendar’s address, at most every 15 minutes', async () => {
    process.env.LUMA_CALENDAR_ICS = 'https://calendar.test/feed.ics'
    const feed = answer(FIXTURE)
    expect(await listEvents(NOV_29, feed)).toHaveLength(3)
    expect(feed).toHaveBeenCalledTimes(1)
    expect(feed.mock.calls[0][0]).toBe('https://calendar.test/feed.ics')
    const minutes = (count: number) => new Date(NOV_29.getTime() + count * 60_000)
    await listEvents(minutes(14), feed)
    expect(feed).toHaveBeenCalledTimes(1)
    await listEvents(minutes(16), feed)
    expect(feed).toHaveBeenCalledTimes(2)
  })

  it('stay what they were where the calendar does not answer, with one line in the log', async () => {
    process.env.LUMA_CALENDAR_ICS = 'https://calendar.test/feed.ics'
    await listEvents(NOV_29, answer(FIXTURE))
    const later = new Date(NOV_29.getTime() + 20 * 60_000)
    const down = answer('Service unavailable', false)
    expect(await listEvents(later, down)).toHaveLength(3)
    expect(down).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0][0])).toMatch(/^\[luma\] /)
    // Not asked again at once.
    await listEvents(new Date(later.getTime() + 60_000), down)
    expect(down).toHaveBeenCalledTimes(1)
    // Something that is no calendar counts as no answer.
    const page = answer('<html>Sign in</html>')
    expect(await listEvents(new Date(later.getTime() + 20 * 60_000), page)).toHaveLength(3)
    expect(log).toHaveBeenCalledTimes(2)
  })

  it('are none where the calendar has never answered', async () => {
    process.env.LUMA_CALENDAR_ICS = 'https://calendar.test/feed.ics'
    const failing = vi.fn(async () => {
      throw new Error('no network')
    })
    expect(await listEvents(NOV_29, failing as unknown as typeof fetch)).toEqual([])
    expect(log).toHaveBeenCalledTimes(1)
  })
})
