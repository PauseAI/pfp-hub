import { createHash } from 'node:crypto'
import type { Enrolls, GroupKind } from '@/generated/prisma/client'
import { isDay } from './days'
import { normalizeEmail } from './email-address'
import { webLink } from './format'
import { isLocal, isProject, type Joining } from './kinds'
import { isHubPage, RESERVED_SLUGS } from './links'
import { SHARE } from './projects'
import { lines, markdown, NAME_TOO_LONG, nameTooLong, oneLine, refuse } from './text'
import { isZip } from './zip'

// What Manage saves: which fields a project, a team and the vacancy have (lib/kinds.ts), and
// what each may hold. The forms of app/manage/ are built from this, and their actions read
// them with it; a field a group does not have is never read. A reader given `why` says there
// why it refuses a form, a line for each field it refuses, which the form that comes back
// shows (lib/kept.ts). No text is refused or cut for its length or its number of lines (since
// 2026-11-29, Simon's word in the vault's item "keep what was typed when a hub form refuses a
// save"): only an address, a number's range, the forms of a day and a link, and a name's length
// (`NAME_MAX` of lib/text.ts, since 2026-12-01) are held.

/** The texts: markdown, rendered by components/markdown.tsx. */
const TEXTS = ['description', 'expectations', 'instructions', 'resources'] as const

/**
 * Besides the texts: a line each, of a card and a page's head; a ZIP code; and what the apply
 * page asks, a question to a line (lib/applications.ts).
 */
export type ContentField =
  (typeof TEXTS)[number] | 'name' | 'commitment' | 'place' | 'zip' | 'questions'

/**
 * What a group keeps for its members (data/rules.ts, rules 3, 31 and 40), which the form sets
 * apart: a project its instructions (its resources everyone reads who opens it), a team its
 * resources.
 */
export function forMembers(kind: GroupKind): readonly ContentField[] {
  return isProject(kind) ? ['instructions'] : ['resources']
}

/**
 * Its kind, how it is joined, whether it is a template and whether it is a quest nobody joins
 * (`enrolls`) decide which fields a group has.
 */
type Shaped = Pick<Joining, 'kind' | 'byApplication'> & {
  template?: boolean
  enrolls?: Joining['enrolls']
}

/**
 * A group's fields, in the order of its form: first what everyone reads, then the members'.
 * Only what a page of v2 shows: a project has the time it takes (`commitment`), a local team
 * its town (`place`) and its ZIP code, from which its distances are measured. What is joined
 * by application says what it expects of applicants and what it asks them, and a project what
 * it expects also where it is joined with one click, as its page shows that whatever its way
 * in (since 2026-11-30, when the quests that took applications stopped: their expectations
 * stay theirs to change). A project that people join has its questions whatever its way in:
 * its Manage shows them below "By application", which whoever manages it picks there (rule 63;
 * since 2026-11-30), and its apply page asks them while it is joined by application. The
 * vacancy has what its page says and asks, and keeps nothing for members. Nor does a template,
 * which nobody is in, joins or applies to, and whose copies get no instructions, expectations
 * or questions (since 2026-11-29: what one has stays stored, and counts again once it is no
 * template).
 */
export function fieldsOf({
  kind,
  byApplication,
  template = false,
  enrolls = null,
}: Shaped): readonly ContentField[] {
  if (kind === 'vacancy') return ['name', 'description', 'questions']
  const asked: ContentField[] = byApplication && !template ? ['expectations', 'questions'] : []
  if (isProject(kind)) {
    if (template) return ['name', 'commitment', 'description', 'resources']
    // A quest nobody joins is applied to by nobody either (rule 7).
    const asks: ContentField[] = enrolls === null ? ['questions'] : []
    return [
      'name',
      'commitment',
      'description',
      'expectations',
      ...asks,
      'resources',
      'instructions',
    ]
  }
  const where: ContentField[] = isLocal(kind) ? ['place', 'zip'] : []
  return ['name', ...where, 'description', ...asked, 'resources']
}

/**
 * What a local community's members edit of it, who do not manage it (data/rules.ts, rule 39):
 * its description and its resources.
 */
export const OF_MEMBERS = ['description', 'resources'] as const satisfies readonly ContentField[]

/** The fields of a group's Manage for the person: all of them, or what a community's member edits. */
export function editedFieldsOf(group: Shaped & { manages: boolean }): readonly ContentField[] {
  const fields = fieldsOf(group)
  return group.manages ? fields : fields.filter((field) => isOfMembers(field))
}

const isOfMembers = (field: string) => (OF_MEMBERS as readonly string[]).includes(field)

/** A page's address: short enough for a link to be read. */
export const SLUG_MAX = 60
export const MINUTES_MAX = 10_000
/** A project's place among the recommended ones. */
export const PLACE_MAX = 99

/**
 * A link somebody typed into a form: null for none, undefined for one no page may link. Kept
 * as it was typed (a page links what `webLink` makes of it), so that what was saved once is
 * no longer when its form is saved again.
 */
export function readLink(value: unknown): string | null | undefined {
  const typed = oneLine(value)
  if (!typed) return null
  return webLink(typed) ? typed : undefined
}

export type GroupContent = { name: string } & Partial<Record<Exclude<ContentField, 'name'>, string>>

/**
 * The fields of a group's form: all it has, or `fields` where the person edits only some of
 * them (`editedFieldsOf`). Null unless all of it is sound: a name where the form has one, of
 * `NAME_MAX` characters at most, and a local team's ZIP code (its distances are measured from it).
 */
export function readContent(
  group: Shaped,
  form: FormData,
  fields?: undefined,
  why?: string[],
): GroupContent | null
export function readContent(
  group: Shaped,
  form: FormData,
  fields: readonly ContentField[],
  why?: string[],
): Partial<GroupContent> | null
export function readContent(
  group: Shaped,
  form: FormData,
  fields: readonly ContentField[] = fieldsOf(group),
  why: string[] = [],
): Partial<GroupContent> | null {
  const content: Partial<GroupContent> = {}
  const refused: (string | false)[] = []
  for (const field of fields) {
    if (field === 'questions') {
      // A form that does not hold the field was opened before the hub had it: its Save must
      // not take back the questions set since, so they are not read, and stay as they are.
      if (!form.has(field)) continue
      // A question to a line: no line is empty.
      content.questions = lines(form.get(field)).replace(/\n+/g, '\n')
      continue
    }
    const isText = (TEXTS as readonly string[]).includes(field)
    const value = isText ? markdown(form.get(field)) : oneLine(form.get(field))
    refused.push(field === 'name' && !value && 'The name is empty.')
    refused.push(field === 'name' && nameTooLong(value) && NAME_TOO_LONG)
    refused.push(field === 'zip' && !isZip(value) && 'A ZIP code has five digits.')
    content[field] = value
  }
  return refuse(why, refused) ? null : content
}

export type StepContent = {
  title: string
  minutes: number | null
  /** The how-to, where its links and what to read for it stand: markdown. */
  body: string
  /** The link of its button: of a step of Get started, and an event's, which is its RSVP. */
  actionUrl: string | null
  /** What a step of Get started's button says; empty: the page words it from the link. */
  actionLabel: string
  /** A step of Get started whose action is "Connect Discord": connecting marks it done. */
  connectsDiscord: boolean
  isEvent: boolean
  /** An event's day, if any (lib/days.ts). */
  day: string | null
  /** A workshop's recording: an event that has one can be done after its day too. */
  recordingUrl: string | null
  /** What a step that asks for a report asks; empty: it asks for none. */
  reportQuestion: string
}

/** A step that is added: its title, and of the rest what is said; the database has the others' defaults. */
export type NewStep = Pick<StepContent, 'title'> & Partial<StepContent>

/** Why a link of a step's button or of a resource is refused (`readPageLink`), named as `what`. */
export function notAPage(what: string): string {
  return `${what} starts with https:// for a page of the web, or with / for a page of the hub, such as /teams, without # or a dot.`
}

/**
 * A link somebody typed for a step's button or a resource: a page of the web, or a page of the
 * hub (`/teams`). Null for none, undefined for one no page may link.
 */
export function readPageLink(value: unknown): string | null | undefined {
  const typed = oneLine(value)
  return isHubPage(typed) ? typed : readLink(typed)
}

/**
 * A step's form (the project ",create hub v2", Spec 14.2): a title; the minutes it takes; its
 * how-to, where its links stand; whether it is an event (its box), an event's day, its link to
 * RSVP and its recording's link; and the question of a step that asks for a report. A step of
 * Get started (`buttons`; admins alone manage Get started) has a button: its link with what it
 * says, or "Connect Discord" in the link's place. Of any other step no button is read but an
 * event's RSVP: whatever else a request holds of one is written as none. Null unless all of it
 * is sound.
 */
export function readStep(form: FormData, buttons: boolean, why: string[] = []): StepContent | null {
  const title = oneLine(form.get('title'))
  const typed = oneLine(form.get('minutes'))
  // Whatever a number field sends for a whole number: 5, 05, 5.0.
  const minutes = typed ? Number(typed) : null
  const body = markdown(form.get('body'))
  const actionUrl = readPageLink(form.get('actionUrl'))
  const actionLabel = oneLine(form.get('actionLabel'))
  const recordingUrl = readLink(form.get('recordingUrl'))
  const reportQuestion = oneLine(form.get('reportQuestion'))
  const isEvent = form.get('isEvent') === 'on'
  const day = oneLine(form.get('day'))
  // In the order of the form.
  const refused = refuse(why, [
    !title && 'The title is empty.',
    day !== '' && !isDay(day) && 'The day of the event is no day.',
    actionUrl === undefined && notAPage(buttons ? 'The link of its button' : 'The link to RSVP'),
    recordingUrl === undefined && 'The link to its recording starts with https://.',
    minutes !== null &&
      !(Number.isInteger(minutes) && minutes >= 1 && minutes <= MINUTES_MAX) &&
      `The minutes are a whole number from 1 to ${MINUTES_MAX.toLocaleString('en-US')}.`,
  ])
  if (refused || actionUrl === undefined || recordingUrl === undefined) return null
  const connectsDiscord = buttons && form.get('connectsDiscord') === 'on'
  return {
    title,
    minutes,
    body,
    // Discord's button stands in the link's place; outside Get started only an event has a link.
    actionUrl: connectsDiscord || !(buttons || isEvent) ? null : actionUrl,
    actionLabel: buttons && !connectsDiscord ? actionLabel : '',
    connectsDiscord,
    isEvent,
    // Only an event has a day and a recording.
    day: isEvent ? day || null : null,
    recordingUrl: isEvent ? recordingUrl : null,
    reportQuestion,
  }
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

/**
 * What only admins set of a project (the project ",create hub v2", Spec 14.1): whether it is
 * listed for everyone (not a team's project, nor a template), its place among the recommended
 * ones (none: not recommended), whether it is a template, and the line on what it is a template
 * for, on its card in Resources (the vault's project ",get protest project template live on the
 * hub", Spec 14.1).
 */
export type ProjectSettings = {
  listed: boolean
  recommended: number | null
  template: boolean
  templateLine: string
}

/**
 * What only admins set of a group that is there, in its Admin: the page's address, whether it is
 * hidden, and of a project what `projectSettingsOf` says. Its lead an admin makes beside a member
 * (`setLead` in data/manage.ts; since 2026-11-29).
 */
export type Settings = { slug: string; hidden: boolean } & Partial<ProjectSettings>

/** What says which settings a group has. */
type Set = { kind: GroupKind; teamId: string | null; enrolls: Enrolls | null; template: boolean }

/**
 * Whether admins set a project's Template, and with `all` its listing and its place: not of a
 * team's project, which is never listed, nor of a template, which everyone in the hub finds on
 * Resources and which stands in no list (since 2026-11-29). What a project had of them stays as
 * it was while it is a template, and counts again once it is none.
 */
export function projectSettingsOf({
  kind,
  teamId,
  enrolls,
  template,
}: Set): 'all' | 'template' | null {
  if (!isProject(kind) || enrolls !== null) return null
  return teamId === null && !template ? 'all' : 'template'
}

/**
 * What only admins set of a group that is being added (Spec 15): the lead by their email
 * address, none for no lead, and whether the group is hidden until it is ready (its
 * checkbox). Its address comes from its name. Null unless the email is sound.
 */
export function readNewSettings(form: FormData, why: string[] = []): NewSettings | null {
  const typed = oneLine(form.get('leadEmail'))
  const leadEmail = typed ? normalizeEmail(typed) : null
  if (refuse(why, [typed !== '' && !leadEmail && 'The lead’s email is no email address.'])) {
    return null
  }
  return { leadEmail, hidden: form.get('hidden') === 'on' }
}

/**
 * And of one that exists (`Settings`): the page's address, whether it is hidden, and of a
 * project what `projectSettingsOf` says it has; no lead, whatever a form opened before
 * 2026-11-29 still sends of one. It is listed where "Share with" says "Everyone" (since
 * 2026-11-29), or, in a form opened before, where the box "Listed for everyone" is ticked. A
 * form without the template's line, opened before the hub had one, leaves the line as it is.
 * Null unless the address, the line and the place are sound.
 */
export function readSettings(group: Set, form: FormData): Settings | null {
  const slug = oneLine(form.get('slug'))
  if (!isSlug(slug)) return null
  const settings = { hidden: form.get('hidden') === 'on' }
  const has = projectSettingsOf(group)
  if (!has) return { slug, ...settings }
  const templateLine = oneLine(form.get('templateLine'))
  const asTemplate = {
    template: form.get('template') === 'on',
    ...(form.has('templateLine') && { templateLine }),
  }
  if (has === 'template') return { slug, ...settings, ...asTemplate }
  const typed = oneLine(form.get('recommended'))
  const recommended = typed ? Number(typed) : null
  const sound =
    recommended === null ||
    (Number.isInteger(recommended) && recommended >= 1 && recommended <= PLACE_MAX)
  if (!sound) return null
  const listed = form.has('share')
    ? oneLine(form.get('share')) === SHARE.listed
    : form.get('listed') === 'on'
  return { slug, ...settings, ...asTemplate, listed, recommended }
}

/**
 * A collab's task as Manage changes it (Spec 14.1): its title, its how-to (markdown, like a
 * step's), whose it is (`people`, the ids of its people, sorted as `holdersOf` sorts them, so
 * that a form's mark of them tells whether they were changed; none: unclaimed), how many people
 * it needs (rule 45), done or not, where its result is (`readResult`), its steps, one to a line
 * (`readTaskSteps`), and the day it is due (null: none).
 */
export type TaskContent = {
  title: string
  body: string
  people: string[]
  needed: number
  done: boolean
  result: string
  steps: string
  due: string | null
}

/**
 * A task's steps as its form has them, one to a line, which whoever has the task ticks on its
 * page (the vault's project ",get protest project template live on the hub", Spec 17): no
 * line is empty. As many as there are lines, each as long as it is (since 2026-11-29; before,
 * 20 of 200 characters at most).
 */
export function readTaskSteps(value: unknown): string {
  return lines(value).replace(/\n+/g, '\n')
}

/**
 * Where a task's result is, as whoever marks it done writes it, or whoever manages its project
 * (the vault's project ",get protest project template live on the hub", Spec 11): a link or a
 * short note, markdown like its how-to.
 */
export function readResult(value: unknown): string {
  return markdown(value)
}

/** The most people a task may need (rule 45): a number to type, not a limit of the hub's. */
export const NEEDED_MAX = 1000

/**
 * A task's form in Manage: its title, its how-to, whose it is ("Claimed by", a box for each of
 * the project's members, of which those ticked are sent) and how many people it needs ("People
 * needed", a whole number from 1), whether it is done, where its result is (a new task's form
 * has neither: it is not done), its steps and its due date (a template's form has its title,
 * how-to and steps alone: its task is nobody's and not done, and a copy gets no due date). Whose
 * it is, the data-access module holds against the project's members. A form without the field
 * of the result, the steps, the due date or the people needed, opened before the hub had them,
 * leaves it as it is (a form of before the people needed also leaves whose it is). Null unless
 * there is a title, the due date, if any, is a day and the people needed a number from 1; `why`
 * says why not.
 */
export function readTask(
  form: FormData,
  why: string[] = [],
):
  | (Omit<TaskContent, 'result' | 'steps' | 'due' | 'people' | 'needed'> & Partial<TaskContent>)
  | null {
  const title = oneLine(form.get('title'))
  const due = oneLine(form.get('due'))
  const typed = oneLine(form.get('needed'))
  const needed = Number(typed)
  const refused = refuse(why, [
    !title && 'The title is empty.',
    due !== '' && !isDay(due) && 'The due date is no day.',
    form.has('needed') &&
      !(typed !== '' && Number.isInteger(needed) && needed >= 1 && needed <= NEEDED_MAX) &&
      `People needed is a number from 1 to ${NEEDED_MAX}.`,
  ])
  if (refused) return null
  const body = markdown(form.get('body'))
  const result = form.has('result') ? readResult(form.get('result')) : undefined
  const steps = form.has('steps') ? readTaskSteps(form.get('steps')) : undefined
  const people = form.getAll('person').map((id) => oneLine(id).slice(0, 100))
  return {
    title,
    body,
    done: form.get('done') === 'on',
    ...(form.has('needed') && { people: holdersOf(people.filter(Boolean)), needed }),
    ...(result !== undefined && { result }),
    ...(steps !== undefined && { steps }),
    ...(form.has('due') && { due: due || null }),
  }
}

/**
 * A team's role as Manage changes it (data/rules.ts, rule 53): its name, its text (markdown),
 * where all else of it stands, and who holds it, by their ids, sorted, so that a form's mark of
 * them tells whether they were changed.
 */
export type RoleContent = { name: string; description: string; holders: string[] }

/**
 * What a new role's text starts with (the vault's item "create a role feature within Teams in
 * the hub", Spec 11): the four things Matilda asked a role to say, a heading each, to write
 * below and to change.
 */
export const NEW_ROLE_TEXT = [
  '## About the role',
  '## Reports to',
  '## Accountabilities and objectives',
  '## Resources and people to know',
].join('\n\n\n')

/** The ids of the role's holders, as a form's boxes send them and as its mark has them. */
export function holdersOf(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort()
}

/**
 * A role's form in Manage: its name, its text, and "Held by", a box for each of the team's
 * members, of which those ticked are sent. Who of them is a member, the data-access module
 * holds against the team. Null unless there is a name, of `NAME_MAX` characters at most; `why`
 * says why not.
 */
export function readRole(form: FormData, why: string[] = []): RoleContent | null {
  const name = oneLine(form.get('name'))
  if (refuse(why, [!name && 'The name is empty.', nameTooLong(name) && NAME_TOO_LONG])) return null
  const holders = form.getAll('holder').map((id) => oneLine(id).slice(0, 100))
  return {
    name,
    description: markdown(form.get('description')),
    holders: holdersOf(holders.filter(Boolean)),
  }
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
 * The kinds of team an admin adds, in their order beside the title of Teams (the project
 * ",create hub v2", Spec 18; there since 2026-11-30, before on "Add to the hub"): a national
 * team and a local group, which is a local circle where its form names no lead who has
 * signed up (`addGroup` in data/manage.ts). A project is created by "Create a project", like
 * anyone's, and listed in its Manage; a volunteer's local community by "Start a local
 * circle".
 */
export const KINDS: readonly GroupKind[] = ['national_team', 'local_group']

/** The kind of what is added, as Teams and its form name it; null for anything else. */
export function readKind(value: unknown): GroupKind | null {
  const kind = oneLine(value) as GroupKind
  return KINDS.includes(kind) ? kind : null
}

/** What is added, and how it will be joined: nobody joins a quest nobody joins by adding it. */
export type Added = Joining & { enrolls: null }

/**
 * How a new one of a kind is joined: a project as whoever adds it says (`open`: with one
 * click), a local group and a local circle with one click (since 2026-11-28), a
 * national team and the vacancy by application.
 */
export function added(kind: GroupKind, open = false): Added {
  const byApplication = isProject(kind) ? !open : !isLocal(kind)
  return { kind, byApplication, enrolls: null }
}

/** What a form that adds a team adds. */
export function addedBy(form: FormData): Added | null {
  const kind = readKind(form.get('kind'))
  return kind && added(kind)
}
