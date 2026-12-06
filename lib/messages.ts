import { firstNameOf, firstOf, shortNameOf, webLink } from './format'
import { markdown } from './text'

// Messages (the vault's project ",implement messaging in the hub", whose Spec is "M N" here): what
// the box to write in may hold, and what a message's text holds besides its words: links, and
// mentions of the channel's people (M 9) and `@channel` (M 4.3). A message is plain text, of
// `LONGEST` characters at most, stored as it was typed: who it mentions is stored beside it,
// fixed when it is sent (data/messages.ts), and a page finds the words again in the text.

/**
 * What the box held, as a message: as it was typed, its line breaks and its spaces with it,
 * but for the empty lines and the spaces around it. Empty: nothing to send.
 */
export function readMessage(value: unknown): string {
  return markdown(value).trim()
}

/**
 * M 14: how many characters a message has at most, sent or edited (Simon, 2026-11-30, as Slack
 * has it): what the database and its history keep of one person is bounded so. A longer one is
 * refused, and stays in the box with why (CLAUDE.md, Layout, 10.3).
 */
export const LONGEST = 40_000

/**
 * Why a message was not sent, as its box says it (components/messages/composer.tsx), and a
 * local circle's hello (`sayHello` of app/teams/actions.ts): `ended`, its project has ended;
 * `gone`, the person may no longer write there; `minute`, `day`, `dms` and `long`, a limit of
 * M 14; `failed`, the hub could not be reached.
 */
export const NOT_SENT = {
  ended: 'Not sent: this project has ended.',
  gone: 'Not sent: you can no longer write here.',
  minute: 'Not sent: too many messages in a minute. Try again in a moment.',
  day: 'Not sent: too much written today. Try again tomorrow.',
  dms: 'Not sent: too many new conversations today.',
  long: `Not sent: longer than ${LONGEST.toLocaleString('en-US')} characters.`,
  failed: 'Not sent: the hub couldn’t be reached. Try again.',
} as const

/**
 * M 6 (Simon, 2026-12-01: "messages stay. account says "deleted account""): who stands where
 * somebody wrote who has deleted their account since, in a channel and in a DM, which keeps what
 * they wrote without their name.
 */
export const DELETED_ACCOUNT = 'Deleted account'

/** M 14: whether a message is longer than it may be (`LONGEST`). */
export function tooLong(text: string): boolean {
  return firstOf(text, LONGEST) !== text
}

/**
 * M 14: how many characters a message has, as `LONGEST` counts them (code points: an emoji is
 * one), which the limit of a day counts of what one person writes.
 */
export function charactersOf(text: string): number {
  return Array.from(text).length
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The id the box made for the message it sends (Spec 14): a message that arrives twice, an
 * answer that got lost, a press sent twice, has it twice, and is stored once
 * (data/messages.ts). The browser makes it, and without scripts the page that holds the box. A
 * form without one gets one of its own.
 */
export function readKey(value: unknown): string {
  const key = typeof value === 'string' ? value.toLowerCase() : ''
  return UUID.test(key) ? key : crypto.randomUUID()
}

/** Whether a value is an id as the box makes one, or a row of the hub has (a UUID). */
export function isId(value: string): boolean {
  return UUID.test(value)
}

/**
 * Where a browser keeps what the box held of a conversation (`localStorage`, across a reload and
 * a deploy: components/messages/composer.tsx): by the person signed in, whom the page's frame
 * names (`data-reader`: components/hub-frame.tsx), and the conversation's page, so that whoever
 * signs in next on the same browser has a box of their own, and never the text that somebody else
 * did not send (rules 56 and 57).
 */
export function draftKey(reader: string, path: string): string {
  return `pfp-hub-draft:${reader}:${path}`
}

/**
 * The six reactions a message's menu offers at once (the prototype's Uncertain choice 31); the
 * picker has all of lib/emoji.ts, which only the server and an open picker load.
 */
/**
 * How often a line of an email setting emails (M 16, 17; the prototype's `FREQUENCIES`): after
 * 10 minutes unread, once a day, never, by the words the setting has ("After 10 minutes": Simon,
 * 2026-12-01, where the prototype said "Within 10 minutes").
 */
export const FREQUENCIES = {
  soon: 'After 10 minutes',
  daily: 'Once a day',
  never: 'Never',
} as const

export type Frequency = keyof typeof FREQUENCIES

/**
 * The lines of an email setting (M 16; the prototype's Uncertain choice 34): of a channel
 * "Mentions and replies" (a mention of the reader, `@channel`, a reply in a thread they wrote
 * in, the hub's line that a task of theirs is past its day) and "Everything else"; of a DM one,
 * for all its messages, which is its `mentions`.
 */
export type EmailLine = 'mentions' | 'rest'

/** What a line emails where nobody chose (M 16; the prototype's `DEFAULT_NOTIFY`). */
export const EMAIL_DEFAULTS: Record<EmailLine, Frequency> = { mentions: 'soon', rest: 'daily' }

/** A frequency a form sends, if it is one. */
export function readFrequency(value: unknown): Frequency | null {
  return typeof value === 'string' && value in FREQUENCIES ? (value as Frequency) : null
}

/**
 * A conversation as a form of its email setting names it: `channel:<its group's id>`,
 * `dm:<the other person's id>`, `conversation:<its own id>` (data/messages.ts, `Of`).
 */
export function writeOf(of: { channel: string } | { dm: string } | { conversation: string }) {
  return 'channel' in of
    ? `channel:${of.channel}`
    : 'dm' in of
      ? `dm:${of.dm}`
      : `conversation:${of.conversation}`
}

/** What a form names by `writeOf`, if it names anything. */
export function readOf(
  value: unknown,
): { channel: string } | { dm: string } | { conversation: string } | null {
  const match =
    typeof value === 'string' ? /^(channel|dm|conversation):([\w-]{1,64})$/.exec(value) : null
  if (!match) return null
  const [, kind, id] = match
  return kind === 'channel' ? { channel: id } : kind === 'dm' ? { dm: id } : { conversation: id }
}

/**
 * Of a form of email settings (components/email-settings.tsx, `EmailList`), each line whose
 * select was changed from what it showed: the conversation, the line, its frequency.
 */
export function readEmailChanges(
  formData: FormData,
): [ReturnType<typeof readOf> & object, EmailLine, Frequency][] {
  const changed: [ReturnType<typeof readOf> & object, EmailLine, Frequency][] = []
  for (const [name, value] of formData.entries()) {
    const match = /^email:(.{1,100}):(mentions|rest)$/.exec(name)
    const of = match && readOf(match[1])
    const frequency = readFrequency(value)
    if (!match || !of || !frequency || formData.get(`was:${name}`) === frequency) continue
    changed.push([of, match[2] as EmailLine, frequency])
  }
  return changed
}

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '🙏', '👀'] as const

/** One of a channel's people, whom a message there may mention (M 4.1, 9). */
export type Mentionable = { id: string; name: string }

/** How many of a text's @ are read for a mention, at most: a text of a million @ costs no more. */
const AT_MOST = 50

/** A letter, a mark or a digit: what continues a word, so that "@Dana" is not "@Danae". */
const WORDLY = /[\p{L}\p{M}\p{N}_]/u

/** The places of a text's @ that begin a word (not "laura@example.org"), the first `AT_MOST`. */
function atsOf(text: string): number[] {
  const ats: number[] = []
  for (
    let at = text.indexOf('@');
    at !== -1 && ats.length < AT_MOST;
    at = text.indexOf('@', at + 1)
  ) {
    if (at === 0 || !WORDLY.test(text[at - 1])) ats.push(at)
  }
  return ats
}

/** Whether `name` (lower case) stands right after the @ at `at`, as a whole word. */
function standsAt(text: string, lower: string, at: number, name: string): boolean {
  const end = at + 1 + name.length
  return lower.startsWith(name, at + 1) && (end >= text.length || !WORDLY.test(text[end]))
}

/** `@channel`, as a whole word: what reaches everyone in a channel (M 4.3). */
const CHANNEL = 'channel'

/** Whether a text says `@channel` (M 4.3), which counts only from whoever manages the group. */
export function saysChannel(text: string): boolean {
  const lower = text.toLowerCase()
  return atsOf(text).some((at) => standsAt(text, lower, at, CHANNEL))
}

/**
 * A person's names as a mention writes them: their name, its short form ("jane d.", which is
 * what an @ puts in for whoever does not read it whole: rule 6 of data/rules.ts), their first.
 */
function namesOf(name: string): string[] {
  const full = name.trim().replace(/\s+/g, ' ').toLowerCase()
  return [...new Set([full, shortNameOf(full).toLowerCase(), firstNameOf(full)])]
}

/**
 * M 9: whom a text mentions of `people`: an @ that begins a word and a name that only one of
 * them has, one of `namesOf`, whatever the case, the longest that fits ("@Dana R." where two
 * are called Dana); and of `picked`, the people the box's suggestions put in,
 * where the text still says @ and one of their names, which tells two of the same name apart.
 * Nobody else: not whoever is not among `people`, not `@channel` (`saysChannel`).
 */
export function mentionsIn(text: string, people: Mentionable[], picked: string[] = []): string[] {
  const ats = atsOf(text)
  if (ats.length === 0) return []
  const lower = text.toLowerCase()
  const whose = new Map<string, Set<string>>()
  for (const person of people) {
    for (const name of namesOf(person.name)) {
      if (name === CHANNEL) continue
      whose.set(name, (whose.get(name) ?? new Set()).add(person.id))
    }
  }
  // Longest first, so that a full name wins over the first name inside it.
  const names = [...whose.keys()].sort((a, b) => b.length - a.length)
  const found = new Set<string>()
  for (const at of ats) {
    const name = names.find((each) => standsAt(text, lower, at, each))
    const ids = name === undefined ? undefined : whose.get(name)
    if (ids?.size === 1) found.add([...ids][0])
  }
  for (const id of picked) {
    const person = people.find((each) => each.id === id)
    if (
      person &&
      ats.some((at) => namesOf(person.name).some((name) => standsAt(text, lower, at, name)))
    ) {
      found.add(id)
    }
  }
  return [...found]
}

/**
 * What a page shows of a message's text, piece by piece (the prototype's `RichText`): its words
 * as they were typed; a link, of http and https alone, which shows its host and path; and a
 * mention, `@` and the name of one of `mentioned`, the people it mentions, or `@channel` where
 * it says that to everyone (M 4.3).
 */
export type Part =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'mention'; text: string }

// A link in plain text: http or https, up to the next space; what closes a sentence after it is
// no part of it (`trimmed`).
const LINK = /https?:\/\/[^\s<>"]+/gi
const CLOSING = new Set('.,;:!?\'’"”)]}')
/** Of each closing bracket, the one that opens it. */
const OPENING: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

/**
 * A link without what closes the sentence around it: "(see https://x.org/a)." gives
 * https://x.org/a. It reads the link once, from its end and then from its start, however long
 * it is: a pattern that ends in `+$` tries again from every place of a long run of brackets, and
 * a link of a text may be a megabyte long (an admin's email; a message sent before it had
 * `LONGEST`: CLAUDE.md, Layout, 10.3).
 */
function trimmed(link: string): string {
  let end = link.length
  while (end > 0 && CLOSING.has(link[end - 1])) end -= 1
  if (end === link.length) return link
  const count: Record<string, number> = { '(': 0, ')': 0, '[': 0, ']': 0, '{': 0, '}': 0 }
  for (let at = 0; at < end; at += 1) {
    if (Object.hasOwn(count, link[at])) count[link[at]] += 1
  }
  // A closing bracket that the link itself opened stays: https://en.wikipedia.org/wiki/X_(Y).
  let kept = end
  for (; kept < link.length; kept += 1) {
    const char = link[kept]
    const opening = OPENING[char]
    if (!opening || count[opening] <= count[char]) break
    count[char] += 1
  }
  return link.slice(0, kept)
}

/** What a link shows: its host and path, a Google document's host alone (the prototype's). */
function linkText(href: string): string {
  const link = webLink(href)
  return link ? link.text.replace(/^(docs\.google\.com)\/.*/, '$1/…') : href
}

/** Where a text's links stand, of http and https alone, without what closes a sentence. */
function linksIn(text: string): { start: number; end: number; href: string }[] {
  const links: { start: number; end: number; href: string }[] = []
  for (const match of text.matchAll(LINK)) {
    const link = trimmed(match[0])
    const web = webLink(link)
    if (web) links.push({ start: match.index, end: match.index + link.length, href: web.href })
  }
  return links
}

/**
 * Where a text names one of `mentioned` (people's names, as `mentionsIn` found them) after an @,
 * and `@channel` where it says that to everyone (`atChannel`), as [start, end], but within a link
 * (`links`).
 */
function mentionsAt(
  text: string,
  mentioned: string[],
  atChannel: boolean,
  links: { start: number; end: number }[],
): [number, number][] {
  const names = [...new Set(mentioned.flatMap(namesOf)), ...(atChannel ? [CHANNEL] : [])].sort(
    (a, b) => b.length - a.length,
  )
  if (names.length === 0) return []
  const lower = text.toLowerCase()
  const found: [number, number][] = []
  for (const at of atsOf(text)) {
    if (links.some(({ start, end }) => at >= start && at < end)) continue
    if (found.some(([start, end]) => at >= start && at < end)) continue
    const name = names.find((each) => standsAt(text, lower, at, each))
    if (name) found.push([at, at + 1 + name.length])
  }
  return found
}

/**
 * M 9, 4.3: what of the box's text will be a mention once it is sent, as [start, end], for the
 * box to show it as one while it is typed (Simon, 2026-12-01): whom `mentionsIn` finds among
 * `people`, the channel's but the writer, with `picked`, whom the suggestions put in, and
 * `@channel` where its writer manages the group (`everyone`), as the hub reads them at Send.
 */
export function mentionsTyped(
  text: string,
  people: Mentionable[],
  picked: string[],
  everyone: boolean,
): [number, number][] {
  const ids = new Set(mentionsIn(text, people, picked))
  const names = people.filter(({ id }) => ids.has(id)).map(({ name }) => name)
  return mentionsAt(text, names, everyone && saysChannel(text), linksIn(text))
}

export function partsOf(text: string, mentioned: string[], atChannel: boolean): Part[] {
  const spans: { start: number; end: number; part: Part }[] = linksIn(text).map(
    ({ start, end, href }) => ({
      start,
      end,
      part: { kind: 'link', text: linkText(href), href },
    }),
  )
  for (const [start, end] of mentionsAt(text, mentioned, atChannel, spans)) {
    spans.push({ start, end, part: { kind: 'mention', text: text.slice(start, end) } })
  }
  spans.sort((a, b) => a.start - b.start)
  const parts: Part[] = []
  let at = 0
  for (const { start, end, part } of spans) {
    if (start > at) parts.push({ kind: 'text', text: text.slice(at, start) })
    parts.push(part)
    at = end
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) })
  return parts
}

/**
 * What the box puts in for a person picked from its suggestions (M 9): their first name, where
 * nobody else of `people` has it, else their name, so that the text says whom it means. Their
 * names are given as everyone in the channel reads them, "Jane D." (data/messages.ts, rule 6):
 * the text is everyone's to read.
 */
export function mentionText(person: Mentionable, people: Mentionable[]): string {
  const first = firstNameOf(person.name)
  const shared = people.some(
    (other) =>
      other.id !== person.id && firstNameOf(other.name).toLowerCase() === first.toLowerCase(),
  )
  return shared ? person.name.trim().replace(/\s+/g, ' ') : first
}
