import { createHash } from 'node:crypto'
import type { GroupKind } from '@/generated/prisma/client'
import { isDay } from './days'
import { normalizeEmail } from './email-address'
import { webLink } from './format'
import { lines, markdown, oneLine } from './text'
import { isZip } from './zip'

// What Manage saves (Spec 18, 20): which fields a stream (with or without application), a local
// group, Getting started and a vacancy have, and what each may hold. The forms of app/manage/
// are built from this, and their actions read them with it; a field a kind does not have is
// never read.

/** The texts: markdown, rendered by components/markdown.tsx. */
const TEXTS = ['description', 'expectations', 'instructions', 'resources'] as const

/** A stream's round (lib/days.ts): its first and last day, the last day it takes applications. */
export const DAYS = ['firstDay', 'lastDay', 'applyBy'] as const
export type DayField = (typeof DAYS)[number]

/**
 * Besides the texts: a line each, of a card and a page's head; a ZIP code; a link; what the
 * apply page asks, a question to a line (lib/applications.ts); and a stream's days.
 */
export type ContentField =
  | (typeof TEXTS)[number]
  | 'name'
  | 'commitment'
  | 'place'
  | 'meetingLine'
  | 'zip'
  | 'lumaUrl'
  | 'questions'
  | DayField

/** What a group keeps for its members (data/rules.ts, rule 3): the form sets them apart. */
export const FOR_MEMBERS: readonly ContentField[] = [
  'meetingLine',
  'lumaUrl',
  'instructions',
  'resources',
]

/** A kind's fields, in the order of its form: first what everyone reads, then the members'. */
export const FIELDS: Record<GroupKind, readonly ContentField[]> = {
  stream: [
    'name',
    'commitment',
    'place',
    ...DAYS,
    'description',
    'expectations',
    'questions',
    'instructions',
    'resources',
  ],
  open_stream: ['name', 'commitment', ...DAYS, 'description', 'instructions', 'resources'],
  getting_started: ['name', 'commitment', 'description', 'instructions', 'resources'],
  local_group: [
    'name',
    'place',
    'zip',
    'commitment',
    'description',
    'expectations',
    'questions',
    'meetingLine',
    'lumaUrl',
    'resources',
  ],
  vacancy: ['name', 'commitment', 'place', 'description', 'questions'],
}

/**
 * A stream, with or without application, and Getting started have steps (Spec 11, 13): the
 * kinds whose pages are at /s/.
 */
export function hasSteps(kind: GroupKind): boolean {
  return kind === 'stream' || kind === 'open_stream' || kind === 'getting_started'
}

/**
 * A stream, with or without application, runs in rounds: it has days (the revamp's Spec 3).
 * Getting started, a local group and a vacancy have none, and are always open.
 */
export function hasRound(kind: GroupKind): boolean {
  return kind === 'stream' || kind === 'open_stream'
}

/** A stream and a local group have a lead; the core team answers for the rest (Spec 13, 16). */
export function hasLead(kind: GroupKind): boolean {
  return kind === 'stream' || kind === 'local_group'
}

export const NAME_MAX = 100
export const LINE_MAX = 200
// Far above any real text: the browser cuts what is pasted beyond it, without a word.
export const TEXT_MAX = 20_000
export const URL_MAX = 500
export const SLUG_MAX = 60
export const MINUTES_MAX = 10_000

const length = (text: string) => Array.from(text).length

/**
 * A link somebody typed into a form: null for none, undefined for one no page may link. Kept
 * as it was typed (a page links what `webLink` makes of it), so that what was saved once is
 * no longer when its form is saved again.
 */
export function readLink(value: unknown): string | null | undefined {
  const typed = oneLine(value)
  if (!typed) return null
  return typed.length <= URL_MAX && webLink(typed) ? typed : undefined
}

export type GroupContent = { name: string } & Partial<
  Record<Exclude<ContentField, 'name' | 'lumaUrl' | DayField>, string> &
    Record<'lumaUrl' | DayField, string | null>
>

/**
 * The fields of a kind's form (Spec 11–13, 16); null unless all of it is sound: a name, a
 * local group's ZIP code (its distances are measured from it), a link that is one, days of
 * the calendar, of which the last is not before the first.
 */
export function readContent(kind: GroupKind, form: FormData): GroupContent | null {
  const content: GroupContent = { name: '' }
  for (const field of FIELDS[kind]) {
    if ((DAYS as readonly string[]).includes(field)) {
      // As with the questions: a form opened before the hub had days takes back none set since.
      if (!form.has(field)) continue
      const day = oneLine(form.get(field))
      if (day && !isDay(day)) return null
      content[field as DayField] = day || null
      continue
    }
    if (field === 'lumaUrl') {
      const link = readLink(form.get(field))
      if (link === undefined) return null
      content.lumaUrl = link
      continue
    }
    if (field === 'questions') {
      // A form that does not hold the field was opened before the hub had it: its Save must
      // not take back the questions set since, so they are not read, and stay as they are.
      if (!form.has(field)) continue
      // A question to a line: no line is empty.
      const questions = lines(form.get(field)).replace(/\n+/g, '\n')
      if (length(questions) > TEXT_MAX) return null
      content.questions = questions
      continue
    }
    const isText = (TEXTS as readonly string[]).includes(field)
    const value = isText ? markdown(form.get(field)) : oneLine(form.get(field))
    const max = isText ? TEXT_MAX : field === 'name' ? NAME_MAX : LINE_MAX
    if (length(value) > max || (field === 'zip' && !isZip(value))) return null
    content[field as Exclude<ContentField, DayField | 'lumaUrl'>] = value
  }
  const { firstDay, lastDay } = content
  if (firstDay && lastDay && lastDay < firstDay) return null
  return content.name ? content : null
}

export type StepContent = {
  title: string
  minutes: number | null
  body: string
  actionUrl: string | null
  isEvent: boolean
  /** An event's day, if any (lib/days.ts); absent where the form had no field for it. */
  day?: string | null
}

/**
 * A step's form (Spec 11, 18): a title; the minutes it takes, its how-to and its link if any;
 * whether it is an event (its box), and an event's day.
 */
export function readStep(form: FormData): StepContent | null {
  const title = oneLine(form.get('title'))
  const typed = oneLine(form.get('minutes'))
  // Whatever a number field sends for a whole number: 5, 05, 5.0.
  const minutes = typed ? Number(typed) : null
  const body = markdown(form.get('body'))
  const actionUrl = readLink(form.get('actionUrl'))
  if (!title || length(title) > LINE_MAX || length(body) > TEXT_MAX) return null
  if (actionUrl === undefined) return null
  if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= MINUTES_MAX)) {
    return null
  }
  const isEvent = form.get('isEvent') === 'on'
  const step = { title, minutes, body, actionUrl, isEvent }
  // As with a group's days: a form opened before steps had days takes back no day set since.
  if (!form.has('day')) return step
  const day = oneLine(form.get('day'))
  if (day && !isDay(day)) return null
  return { ...step, day: isEvent ? day || null : null }
}

/** The last part of a page's address: lower-case letters and digits, joined by hyphens. */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function isSlug(value: string): boolean {
  return value.length <= SLUG_MAX && SLUG.test(value)
}

/** The address a name gives its page: "Op-eds & letters" is op-eds-letters. May be empty. */
export function slugOf(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, '')
}

export type NewSettings = { leadEmail: string | null; hidden: boolean }
export type Settings = NewSettings & { slug: string }

/**
 * What only admins set of a group that is being added (Spec 15): the lead by their email
 * address, none for no lead, and whether the group is hidden until it is ready (its
 * checkbox). Its address comes from its name. Null unless the email is sound.
 */
export function readNewSettings(form: FormData): NewSettings | null {
  const typed = oneLine(form.get('leadEmail'))
  const leadEmail = typed ? normalizeEmail(typed) : null
  if (typed && !leadEmail) return null
  return { leadEmail, hidden: form.get('hidden') === 'on' }
}

/** And of one that exists: the page's address too. Null unless that and the email are sound. */
export function readSettings(form: FormData): Settings | null {
  const slug = oneLine(form.get('slug'))
  const settings = readNewSettings(form)
  return settings && isSlug(slug) ? { slug, ...settings } : null
}

/** What a form shows of a value, to tell on Save whether its user changed it. */
export function mark(value: string | number | boolean | null | undefined): string {
  return createHash('sha256')
    .update(String(value ?? ''))
    .digest('base64url')
    .slice(0, 16)
}

/**
 * Of what a form sent, what its user changed. A form of Manage carries, as `was.<field>`, the
 * mark of every value it showed when it was opened (`Marks` in components/form.tsx), and its
 * action writes only the fields that differ from it: whoever saves a form that stood open for
 * an hour takes back nothing another has saved in the meantime. Two who change the same field:
 * the later one stands. A request without marks changes all it holds.
 */
export function changed<Read extends object>(read: Read, form: FormData): Partial<Read> {
  const fields = Object.entries(read).filter(
    ([field, value]) => oneLine(form.get(`was.${field}`)) !== mark(value),
  )
  return Object.fromEntries(fields) as Partial<Read>
}

/**
 * The kinds, in the order "Add to the hub" offers them. A stream without application is a
 * stream whose form had "People can join without applying" ticked (`addedKind`); Getting
 * started is never added.
 */
export const KINDS: readonly GroupKind[] = ['stream', 'local_group', 'vacancy']

/** The kind of what is added, as "Add to the hub" and its form name it; null for anything else. */
export function readKind(value: unknown): GroupKind | null {
  const kind = oneLine(value) as GroupKind
  return KINDS.includes(kind) ? kind : null
}

/** The checkbox of a new stream's form that makes it one anybody joins without applying. */
export const OPEN = 'open'

/** What a form of "Add to the hub" adds: a stream with OPEN ticked is one without application. */
export function addedKind(form: FormData): GroupKind | null {
  const kind = readKind(form.get('kind'))
  return kind === 'stream' && form.get(OPEN) === 'on' ? 'open_stream' : kind
}
