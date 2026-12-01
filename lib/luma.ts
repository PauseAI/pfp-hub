// Our events, from PFP's public Luma calendar (the vault's task "add a events and groups map",
// Spec, Events): its iCalendar feed, the address a calendar app subscribes to, read at most
// every 15 minutes. Nothing is entered in the hub. Without `LUMA_CALENDAR_ICS` production has
// no events (with `fixture`, the fixture's: the walkthrough against a production build), and a
// local run or a test those of a fixture in the repository,
// lib/luma-fixture.ics: the feed as it was on 2026-11-29, without its hosts' names, each event
// as many days later as the fixture is old. Local work touches no service.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { env } from './env'
import { webLink } from './format'

export type LumaEvent = {
  /** Its id at Luma, "evt-7bHePD5a0jGCxex": the last part of its path below /map/events. */
  id: string
  title: string
  start: Date
  end: Date | null
  /** Its page at Luma, where one RSVPs. */
  url: string
  /**
   * Where it is, in person: the venue as Luma words it, if it does, and where that lies. An
   * event without coordinates is online (Spec, Events, 2).
   */
  venue: { name: string | null; lat: number; lon: number } | null
}

/** A feed is read up to this many characters, and this many events of it. */
const MOST = { characters: 2_000_000, events: 500 }

/** An iCalendar text as it stands: `\n` a line break, `\,` `\;` `\\` the character. */
function plain(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_, escaped: string) =>
    escaped === 'n' || escaped === 'N' ? '\n' : escaped,
  )
}

/** "20261205T170000Z", or a day alone, as a time: Luma writes them in UTC. */
function timeOf(value: string | undefined): Date | null {
  const parts = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(value ?? '')
  if (!parts) return null
  const [year, month, day, hour = '0', minute = '0', second = '0'] = parts.slice(1)
  const time = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second)
  return Number.isNaN(time) ? null : new Date(time)
}

const ID = /^[A-Za-z0-9_-]{1,100}$/
const ON_LUMA = /https:\/\/(?:luma\.com|lu\.ma)\/[A-Za-z0-9/_-]+/

/**
 * The venue's name: the location, unless that is an address of the web (an online event's
 * page, another site's event), then the lines below "Address:" in the description; without
 * the country.
 */
function venueName(location: string, description: string): string | null {
  const lines = /^https?:\/\//.test(location)
    ? (description.split('\n\nAddress:\n')[1]?.split('\n\n')[0].split('\n') ?? [])
    : [location]
  const name = lines
    .map((line) => line.trim())
    .filter((line) => line && line !== 'United States')
    .join(', ')
    .replace(/, (?:USA|United States)$/, '')
  return name || null
}

/**
 * The events of an iCalendar feed, as Luma writes one, in its order: each `VEVENT` that has an
 * id, a title and a start. What is not an event, or lacks one of them, is left out, and so is
 * a cancelled one.
 */
export function parseCalendar(text: string): LumaEvent[] {
  // A long line is folded: its next line begins with a space or a tab.
  const lines = text
    .slice(0, MOST.characters)
    .replace(/\r?\n[ \t]/g, '')
    .split(/\r?\n/)
  const events: LumaEvent[] = []
  let fields: Record<string, string> | null = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') fields = {}
    else if (line === 'END:VEVENT' && fields) {
      const event = eventOf(fields)
      if (event && events.length < MOST.events) events.push(event)
      fields = null
    } else if (fields) {
      // "NAME;PARAMETER=…:value": the name ends at the first semicolon or colon.
      const colon = line.indexOf(':')
      if (colon > 0) fields[line.slice(0, colon).split(';')[0]] = line.slice(colon + 1)
    }
  }
  return events
}

function eventOf(fields: Record<string, string>): LumaEvent | null {
  const id = (fields.UID ?? '').split('@')[0]
  const title = plain(fields.SUMMARY ?? '').trim()
  const start = timeOf(fields.DTSTART)
  if (!ID.test(id) || !title || !start) return null
  // A cancelled event is none of ours any more (iCalendar's `STATUS:CANCELLED`; Luma writes
  // `TENTATIVE` on every event of the feed of 2026-11-29, which had no cancelled one).
  if ((fields.STATUS ?? '').trim().toUpperCase() === 'CANCELLED') return null
  const description = plain(fields.DESCRIPTION ?? '')
  const location = plain(fields.LOCATION ?? '').trim()
  // The page the description names, or the event's own by its id: of Luma, nothing else.
  const page = ON_LUMA.exec(description)?.[0] ?? ON_LUMA.exec(location)?.[0]
  const url = webLink(page)?.href ?? `https://luma.com/event/${id}`
  const [lat, lon] = (fields.GEO ?? '').split(';').map(Number)
  const placed = fields.GEO !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  return {
    id,
    title,
    start,
    end: timeOf(fields.DTEND),
    url,
    venue: placed ? { name: venueName(location, description), lat, lon } : null,
  }
}

/** The events that are not over at `now`, soonest first (Spec, Events, 2). */
export function upcoming(events: LumaEvent[], now = new Date()): LumaEvent[] {
  return events
    .filter((event) => (event.end ?? event.start) >= now)
    .sort((a, b) => a.start.getTime() - b.start.getTime() || a.id.localeCompare(b.id))
}

/** How long a read of the feed is good for. */
const FRESH_MS = 15 * 60_000

let kept: { at: number; events: LumaEvent[] } | null = null

/** For the tests: as if the feed had never been read. */
export function forgetEvents(): void {
  kept = null
}

/** The day the fixture's feed was read. */
const FIXTURE_DAY = Date.UTC(2026, 10, 29)
const DAY_MS = 86_400_000

/**
 * The fixture's events, each as many whole days later as the fixture is old at `now`: a local
 * run has the calendar as it stood on the day the fixture was made, three events ahead, on
 * whatever day it runs. (By the clock an event then starts an hour off across a change of the
 * clocks.)
 */
function fixtureEvents(now: number): LumaEvent[] {
  const old = Math.max(0, Math.floor((now - FIXTURE_DAY) / DAY_MS)) * DAY_MS
  const later = (time: Date) => new Date(time.getTime() + old)
  const fixture = readFileSync(join(process.cwd(), 'lib/luma-fixture.ics'), 'utf8')
  return parseCalendar(fixture).map((event) => ({
    ...event,
    start: later(event.start),
    end: event.end && later(event.end),
  }))
}

/**
 * Every event of the calendar, read at most every 15 minutes. Where the feed does not answer,
 * or answers with something else, the events are those of the last read that worked, or none,
 * and one line says so in the log; the next try is 15 minutes on. Without the feed's address
 * there are none in production (`validateEnv` says so at its start), and the fixture's
 * anywhere else; `fixture` as the address gives the fixture's in production too. `fetchFeed` is the
 * tests'.
 */
async function allEvents(fetchFeed: typeof fetch, now: number): Promise<LumaEvent[]> {
  const address = env.LUMA_CALENDAR_ICS
  if (address === 'fixture') return fixtureEvents(now)
  if (!address) return env.isProduction ? [] : fixtureEvents(now)
  if (kept && now - kept.at < FRESH_MS) return kept.events
  try {
    const response = await fetchFeed(address, { signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const text = await response.text()
    if (!text.startsWith('BEGIN:VCALENDAR')) throw new Error('not a calendar')
    kept = { at: now, events: parseCalendar(text) }
  } catch (error) {
    console.error(`[luma] The calendar could not be read: ${String(error)}`)
    kept = { at: now, events: kept?.events ?? [] }
  }
  return kept.events
}

/** Our upcoming events, soonest first: what the map page shows (Spec, Events). */
export async function listEvents(now = new Date(), fetchFeed = fetch): Promise<LumaEvent[]> {
  return upcoming(await allEvents(fetchFeed, now.getTime()), now)
}
