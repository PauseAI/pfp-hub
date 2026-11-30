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
// of that leaves them working. They change nothing else and open nothing else. The email of a
// local group established near its reader (rule 64 of data/rules.ts; since 2026-11-30) has the
// same two, which name `groups` in place of conversations: whether such emails come, for
// whoever is in the hub, with messaging or without.

/**
 * What a link of an email names: its reader, of each conversation the lines that put it there,
 * and of the email of a local group near them, `groups`.
 */
export type Stops = {
  person: string
  lines: [conversation: string, lines: EmailLine[]][]
  groups?: true
}

/** The page that opens the email settings of an email's conversations without signing in (M 19). */
export const EMAILS_PATH = '/emails'

/** The address of the one click (RFC 8058), which a mail program posts to. */
export const UNSUBSCRIBE_PATH = '/api/messages/unsubscribe'

// A conversation and its lines, as a link writes them: "<id>.m", "<id>.r", "<id>.mr".
const LETTER: Record<EmailLine, string> = { mentions: 'm', rest: 'r' }
const PART = /^([A-Za-z0-9-]{1,64})\.(m|r|mr)$/
/** The part that names the emails of a local group near the reader (rule 64). */
const GROUPS = 'groups'

let key: Promise<string> | undefined

/** The signature of what a link names, by the database's key. */
async function signatureOf(person: string, lines: string): Promise<string> {
  key ??= emailLinkKey()
  return createHmac('sha256', await key)
    .update(`${person}\n${lines}`)
    .digest('base64url')
    .slice(0, 32)
}

/** What a link carries in its query: the reader, the conversations with their lines, the signature. */
async function queryOf({ person, lines, groups }: Stops): Promise<string> {
  const written = [
    ...lines.map(([id, of]) => `${id}.${of.map((line) => LETTER[line]).join('')}`),
    ...(groups ? [GROUPS] : []),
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
  const query = await queryOf(stops)
  return {
    settings: `${env.BETTER_AUTH_URL}${EMAILS_PATH}?${query}`,
    unsubscribe: `${env.BETTER_AUTH_URL}${UNSUBSCRIBE_PATH}?${query}`,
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
  if (person.length > 64 || written.length > 2000) return null
  const expected = Buffer.from(await signatureOf(person, written))
  const given = Buffer.from(sig)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  const lines: Stops['lines'] = []
  let groups = false
  for (const part of written.split(',')) {
    if (part === GROUPS) {
      groups = true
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
  return { person, lines, ...(groups && { groups: true }) }
}

/** Forgets the key the process holds (tests, which empty the database before each). */
export function forgetEmailLinkKey(): void {
  key = undefined
}
