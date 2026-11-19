import { createHash } from 'node:crypto'
import type { GroupKind } from '@/generated/prisma/client'
import { isDay } from './days'
import { normalizeEmail } from './email-address'
import { webLink } from './format'
import { isLocal, isProject, type Joining } from './kinds'
import { RESERVED_SLUGS } from './links'
import { lines, markdown, oneLine } from './text'
import { isZip } from './zip'

// What Manage saves: which fields a project, a team and the vacancy have (lib/kinds.ts), and
// what each may hold. The forms of app/manage/ are built from this, and their actions read
// them with it; a field a group does not have is never read.

/** The texts: markdown, rendered by components/markdown.tsx. */
const TEXTS = ['description', 'expectations', 'instructions', 'resources'] as const

/**
 * Besides the texts: a line each, of a card and a page's head; a ZIP code; and what the apply
 * page asks, a question to a line (lib/applications.ts).
 */
export type ContentField =
  (typeof TEXTS)[number] | 'name' | 'commitment' | 'place' | 'zip' | 'questions'

/** What a group keeps for its members (data/rules.ts, rule 3): the form sets them apart. */
export const FOR_MEMBERS: readonly ContentField[] = ['instructions', 'resources']

/** How a group is joined decides, with its kind, which fields it has. */
type Shaped = Pick<Joining, 'kind' | 'byApplication'>

/**
 * A group's fields, in the order of its form: first what everyone reads, then the members'.
 * What is joined by application says what it expects of applicants and what it asks them; a
 * local team has its ZIP code, from which its distances are measured; the vacancy keeps
 * nothing for members.
 */
export function fieldsOf({ kind, byApplication }: Shaped): readonly ContentField[] {
  if (kind === 'vacancy') return ['name', 'commitment', 'place', 'description', 'questions']
  const asked: ContentField[] = byApplication ? ['expectations', 'questions'] : []
  if (isProject(kind)) {
    const place: ContentField[] = byApplication ? ['place'] : []
    return ['name', 'commitment', ...place, 'description', ...asked, 'instructions', 'resources']
  }
  const zip: ContentField[] = isLocal(kind) ? ['zip'] : []
  return ['name', 'place', ...zip, 'commitment', 'description', ...asked, 'resources']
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

export type GroupContent = { name: string } & Partial<Record<Exclude<ContentField, 'name'>, string>>

/**
 * The fields of a group's form; null unless all of it is sound: a name, and a local team's
 * ZIP code (its distances are measured from it).
 */
export function readContent(group: Shaped, form: FormData): GroupContent | null {
  const content: GroupContent = { name: '' }
  for (const field of fieldsOf(group)) {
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
    content[field] = value
  }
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
 * A step's form: a title; the minutes it takes, its how-to and its link if any; whether it is
 * an event (its box), and an event's day.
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
  // As with the questions: a form opened before steps had days takes back no day set since.
  if (!form.has('day')) return step
  const day = oneLine(form.get('day'))
  if (day && !isDay(day)) return null
  return { ...step, day: isEvent ? day || null : null }
}

/**
 * The last part of a page's address: lower-case letters and digits, joined by hyphens, and
 * none of the addresses the hub keeps for its own pages (`RESERVED_SLUGS`).
 */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function isSlug(value: string): boolean {
  return value.length <= SLUG_MAX && SLUG.test(value) && !RESERVED_SLUGS.includes(value)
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
 * The kinds "Add to the hub" offers, in its order: what it offered before v2, in v2's kinds
 * (the project ",create hub v2", Spec 18, changes them). A quest nobody joins is never added.
 */
export const KINDS: readonly GroupKind[] = ['quest', 'local_group', 'vacancy']

/** The kind of what is added, as "Add to the hub" and its form name it; null for anything else. */
export function readKind(value: unknown): GroupKind | null {
  const kind = oneLine(value) as GroupKind
  return KINDS.includes(kind) ? kind : null
}

/** The checkbox of a new project's form that makes it one anybody joins without applying. */
export const OPEN = 'open'

/** What is added, and how it will be joined: nobody joins a quest nobody joins by adding it. */
export type Added = Joining & { enrolls: null }

/**
 * How a new one of a kind is joined: a project as whoever adds it says, a local community
 * with one click, everything else by application.
 */
export function added(kind: GroupKind, open: boolean): Added {
  const byApplication = isProject(kind) ? !open : kind !== 'local_community'
  return { kind, byApplication, enrolls: null }
}

/** What a form of "Add to the hub" adds: a quest with OPEN ticked is one anybody joins. */
export function addedBy(form: FormData): Added | null {
  const kind = readKind(form.get('kind'))
  return kind && added(kind, form.get(OPEN) === 'on')
}
