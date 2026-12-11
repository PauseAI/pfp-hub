import { createHmac, timingSafeEqual } from 'node:crypto'
import { emailLinkKey } from '@/data/messages'
import { env } from './env'
import type { EmailLine } from './messages'

// The links of messaging's emails that work without signing in (the vault's project
// ",implement messaging in the hub", Spec 19): the page that opens the email setting of each
// conversation in an email, for its reader (`/emails`), and the one click of `List-Unsubscribe`
// (RFC 8058), which sets to never, for each of them, the lines that put it into the email
// (`/api/messages/unsubscribe`). Both name the reader and the conversations, with the lines, and
// are signed by a key of the database's (`emailLinkKey`), not by `BETTER_AUTH_SECRET`: a new one
// of that leaves them working. They change nothing else and open nothing else. A link names the
// first conversations of its email, as many as it may (`NAMED`): what an email holds of more is
// set in the hub. The email of a new project of a team of its reader's (rule 65 of
// data/rules.ts; since 2026-12-01) has the same two, which name `projects` in place of
// conversations: whether such emails come, for whoever is in the hub, with messaging or without;
// and so has the email of a new event of a team or a project of its reader's (rule 72; since
// 2026-12-11), which name `events`. Until 2026-12-09 the email of a local group established
// near its reader had them too, naming `groups` (`GONE`).

/**
 * What a link of an email names: its reader, of each conversation the lines that put it there,
 * of the email of a team's new project `projects`, and of the email of a new event `events`.
 */
export type Stops = {
  person: string
  lines: [conversation: string, lines: EmailLine[]][]
  projects?: true
  events?: true
}

/** The page that opens the email settings of an email's conversations without signing in (M 19). */
export const EMAILS_PATH = '/emails'

/** The address of the one click (RFC 8058), which a mail program posts to. */
export const UNSUBSCRIBE_PATH = '/api/messages/unsubscribe'

// A conversation and its lines, as a link writes them: "<id>.m", "<id>.r", "<id>.mr".
const LETTER: Record<EmailLine, string> = { mentions: 'm', rest: 'r' }
const PART = /^([A-Za-z0-9-]{1,64})\.(m|r|mr)$/
/**
 * The part that named the emails of a local group established near the reader, which the hub
 * sent until 2026-12-09 (the vault's item "list hub members nearby on local groups too, for
 * members only, and drop the email of a new local group"): a link of one of them still opens,
 * and names nothing.
 */
const GONE = 'groups'
/** The part that names the emails of a new project of a team of the reader's (rule 65). */
const PROJECTS = 'projects'
/** The part that names the emails of a new event of a team or a project of the reader's (rule 72). */
const EVENTS = 'events'

/**
 * How many conversations a link names at most, the first of its email: the page of its settings
 * as many as a link that is read may be long (`readStops`: 2,048 characters, a conversation 40),
 * the one click fewer, since its address goes into a header of the email, whose lines a mail
 * server takes up to 998 characters long (RFC 5322, 2.1.1). An email that held more than 50
 * conversations had links that named them all, and that opened and stopped nothing (2026-11-30).
 */
const NAMED = { page: 50, click: 18 }

let key: Promise<string> | undefined

/** The signature of what a link names, by the database's key. */
async function signatureOf(person: string, lines: string): Promise<string> {
  // A key that could not be read is asked for again: kept, the failure of one moment (the
  // database away as the first email leaves) refused every email and every link of this process.
  key ??= emailLinkKey().catch((error: unknown) => {
    key = undefined
    throw error
  })
  return createHmac('sha256', await key)
    .update(`${person}\n${lines}`)
    .digest('base64url')
    .slice(0, 32)
}

/**
 * What a link carries in its query: the reader, the first `atMost` conversations with their
 * lines, `projects` and `events` where it names them, and the signature.
 */
async function queryOf(
  { person, lines, projects, events }: Stops,
  atMost: number,
): Promise<string> {
  const written = [
    ...lines.slice(0, atMost).map(([id, of]) => `${id}.${of.map((line) => LETTER[line]).join('')}`),
    ...(projects ? [PROJECTS] : []),
    ...(events ? [EVENTS] : []),
  ].join(',')
  const params = new URLSearchParams({
    for: person,
    c: written,
    sig: await signatureOf(person, written),
  })
  return params.toString()
}

/** The page of an email's settings and the address of its one click, both whole addresses. */
export async function stopLinks(stops: Stops): Promise<{ settings: string; unsubscribe: string }> {
  return {
    settings: `${env.BETTER_AUTH_URL}${EMAILS_PATH}?${await queryOf(stops, NAMED.page)}`,
    unsubscribe: `${env.BETTER_AUTH_URL}${UNSUBSCRIBE_PATH}?${await queryOf(stops, NAMED.click)}`,
  }
}

/** What a link's query names, where its signature holds; null for anything else. */
export async function readStops(query: {
  for?: unknown
  c?: unknown
  sig?: unknown
}): Promise<Stops | null> {
  const { for: person, c: written, sig } = query
  if (typeof person !== 'string' || typeof written !== 'string' || typeof sig !== 'string') {
    return null
  }
  if (person.length > 64 || written.length > 2048) return null
  const expected = Buffer.from(await signatureOf(person, written))
  const given = Buffer.from(sig)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  const lines: Stops['lines'] = []
  let projects = false
  let events = false
  for (const part of written.split(',')) {
    if (part === GONE) continue
    if (part === PROJECTS) {
      projects = true
      continue
    }
    if (part === EVENTS) {
      events = true
      continue
    }
    const match = PART.exec(part)
    if (!match) return null
    const [, id, letters] = match
    lines.push([
      id,
      letters === 'm' ? ['mentions'] : letters === 'r' ? ['rest'] : ['mentions', 'rest'],
    ])
  }
  return { person, lines, ...(projects && { projects: true }), ...(events && { events: true }) }
}

/** Forgets the key the process holds (tests, which empty the database before each). */
export function forgetEmailLinkKey(): void {
  key = undefined
}
