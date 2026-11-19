import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { dateOfDay, dayOfDate, hasPassed, hubToday } from '@/lib/days'
import { hasLead, hasSteps, isProject } from '@/lib/kinds'
import {
  isSlug,
  slugOf,
  type Added,
  type GroupContent,
  type NewSettings,
  type Settings,
  type StepContent,
} from '@/lib/manage'
import { stepOrder } from './groups'
import { admit } from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { isAdmin, managedBy } from './rules'

// What Manage reads and writes: rule 10 for a group's lead and for admins, rule 11
// for admins alone. Each write carries its rule in its own statement, so that it changes
// nothing for anybody else; the caller has checked the values (lib/manage.ts).

/** Where a group's pages are. */
export type GroupPlace = { kind: GroupKind; slug: string }
const place = { kind: true, slug: true } satisfies Prisma.GroupSelect

const managedFields = {
  ...place,
  id: true,
  name: true,
  description: true,
  expectations: true,
  questions: true,
  instructions: true,
  resources: true,
  commitment: true,
  place: true,
  zip: true,
  byApplication: true,
  enrolls: true,
  listed: true,
  teamId: true,
  ended: true,
  hidden: true,
  discordChannelId: true,
  leadId: true,
  lead: { select: { email: true } },
  steps: {
    orderBy: stepOrder,
    select: {
      id: true,
      title: true,
      minutes: true,
      body: true,
      actionUrl: true,
      isEvent: true,
      day: true,
    },
  },
} satisfies Prisma.GroupSelect

type ManagedStep = Prisma.GroupGetPayload<{ select: typeof managedFields }>['steps'][number]

export type ManagedGroup = Omit<
  Prisma.GroupGetPayload<{ select: typeof managedFields }>,
  'lead' | 'steps'
> & {
  /** The lead's address, by which admins name a lead; null for everybody else. */
  leadEmail: string | null
  /** Each with an event's day as a day, and whether it has passed (lib/days.ts). */
  steps: (Omit<ManagedStep, 'day'> & { day: string | null; past: boolean })[]
}

/**
 * Rule 10: a group as whoever manages it edits it, by its id or its address: everything its
 * pages show, and its steps in order. Null for everybody else.
 */
export async function getManaged(
  person: Person,
  where: { id: string } | { slug: string },
): Promise<ManagedGroup | null> {
  const group = await prisma.group.findFirst({
    where: { ...where, ...managedBy(person) },
    select: managedFields,
  })
  if (!group) return null
  const { lead, steps, ...managed } = group
  const today = hubToday()
  return {
    ...managed,
    leadEmail: person.isAdmin ? (lead?.email ?? null) : null,
    steps: steps.map((step) => {
      const shown = { ...step, day: dayOfDate(step.day) }
      return { ...shown, past: hasPassed(shown, today) }
    }),
  }
}

// A day of a form as its column takes it; undefined, a day that is not given, stays unwritten.
const dateOf = (day: string | null | undefined) => (day === undefined ? undefined : dateOfDay(day))

// A group's own content, by name, of the fields it is given: whatever else a caller has put
// beside them is not written.
function contentFields<Content extends Partial<GroupContent>>(content: Content) {
  const { name, commitment, place, zip } = content
  const { description, expectations, instructions, resources, questions } = content
  return {
    name,
    commitment,
    place,
    zip,
    description,
    expectations,
    instructions,
    resources,
    questions,
  }
}

/**
 * Rule 10: changes what a group's pages show, and of the group nothing else: not its kind,
 * its address or its lead. Only the fields it is given (lib/manage.ts, `changed`). False,
 * changing nothing, unless the person manages the group.
 */
export async function updateContent(
  person: Person,
  groupId: string,
  content: Partial<GroupContent>,
): Promise<boolean> {
  const data = contentFields(content)
  const where = { id: groupId, ...managedBy(person) }
  // Given no field at all, Prisma writes nothing and counts nothing: the rule is asked alone.
  const isEmpty = Object.values(data).every((value) => value === undefined)
  const count = isEmpty
    ? await prisma.group.count({ where })
    : (await prisma.group.updateMany({ where, data })).count
  return count > 0
}

// A step's own fields, of those it is given, and nothing else a caller may have put beside them;
// an event's day as its column takes it.
const stepFields = <Step extends Partial<StepContent>>({
  title,
  minutes,
  body,
  actionUrl,
  isEvent,
  day,
}: Step) =>
  ({ title, minutes, body, actionUrl, isEvent, day: dateOf(day) }) as {
    [Field in Exclude<keyof StepContent, 'day'>]: Step[Field]
  } & { day: Date | null | undefined }

const isCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code

/**
 * Rule 10: adds a step, as the last, to a quest; nothing else has steps.
 * A step that is the last one over again, to the letter, is the same Save sent twice and adds
 * nothing. Returns the group, or null, changing nothing, unless the person manages it.
 */
export async function addStep(
  person: Person,
  groupId: string,
  step: StepContent,
): Promise<GroupPlace | null> {
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...managedBy(person) },
    select: { ...place, steps: { orderBy: [{ position: 'desc' }, { id: 'desc' }], take: 1 } },
  })
  if (!group || !hasSteps(group.kind)) return null
  const { steps, ...where } = group
  const fields = stepFields(step)
  const last = steps.at(0)
  const again =
    last &&
    Object.entries(fields).every(
      ([field, value]) =>
        value === undefined || String(last[field as keyof typeof fields]) === String(value),
    )
  if (again) return where
  try {
    await prisma.step.create({ data: { ...fields, groupId, position: (last?.position ?? 0) + 1 } })
  } catch (error) {
    // P2003: the group has been removed in the meantime.
    if (isCode(error, 'P2003')) return null
    throw error
  }
  return where
}

/** A step the person manages, with its group's steps in order (rule 10); null otherwise. */
async function managedStep(person: Person, stepId: string) {
  const step = await prisma.step.findFirst({
    where: { id: stepId, group: managedBy(person) },
    select: {
      group: { select: { ...place, steps: { orderBy: stepOrder, select: { id: true } } } },
    },
  })
  if (!step) return null
  const { steps, ...group } = step.group
  return { group, ids: steps.map(({ id }) => id) }
}

/**
 * Rule 10: changes a step's title, time, how-to, link, whether it is an event and its day, of
 * them the ones it is given. Who has marked it done stays so, also when its day changes.
 * Returns where the step is (its group, and its number among the group's steps), or null,
 * changing nothing.
 */
export async function updateStep(
  person: Person,
  stepId: string,
  step: Partial<StepContent>,
): Promise<(GroupPlace & { number: number }) | null> {
  const found = await managedStep(person, stepId)
  if (!found) return null
  await prisma.step.updateMany({
    where: { id: stepId, group: managedBy(person) },
    data: stepFields(step),
  })
  return { ...found.group, number: found.ids.indexOf(stepId) + 1 }
}

/**
 * Rule 10: moves a step one place up (`by` -1) or down (1) among its group's steps; at the
 * end of the list it stays. Members keep their progress: it hangs on the step, not its place.
 */
export async function moveStep(
  person: Person,
  stepId: string,
  by: -1 | 1,
): Promise<GroupPlace | null> {
  const found = await managedStep(person, stepId)
  if (!found) return null
  const { group, ids } = found
  const from = ids.indexOf(stepId)
  const to = from + by
  if (to >= 0 && to < ids.length) {
    ids[from] = ids[to]
    ids[to] = stepId
    const places = ids.map((id, index) => ({ id, position: index + 1 }))
    // Every step gets its number, always in the same order of rows: two who move steps of one
    // list at the same moment wait for each other instead of blocking each other for good.
    places.sort((a, b) => a.id.localeCompare(b.id))
    await prisma.$transaction(
      places.map(({ id, position }) =>
        prisma.step.updateMany({ where: { id, group: managedBy(person) }, data: { position } }),
      ),
    )
  }
  return group
}

/** Rule 10: removes a step, and with it who has marked it done. */
export async function removeStep(person: Person, stepId: string): Promise<GroupPlace | null> {
  const found = await managedStep(person, stepId)
  if (!found) return null
  await prisma.step.deleteMany({ where: { id: stepId, group: managedBy(person) } })
  return found.group
}

// What a page is called when its name holds no letter or digit to make an address of.
const UNNAMED: Record<GroupKind, string> = {
  quest: 'quest',
  collab: 'collab',
  local_community: 'local-community',
  local_group: 'local-group',
  national_team: 'national-team',
  vacancy: 'vacancy',
}

/**
 * Rule 11: an admin adds a project, a team or a vacancy to the hub (`added` in lib/manage.ts
 * says how it is joined; a quest nobody joins is never added), with what its form held: the
 * content, and whether it is hidden. Its address comes from the name ("Town halls" is
 * town-halls; a second one town-halls-2). A project an admin adds is listed for everyone, as
 * every stream was. What is joined by application has a lead from its first moment (but the
 * vacancy): whoever has the address that was named, else the admin who adds it. `leadUnknown`
 * says that nobody has the address that was named. The lead is a member with that. One of
 * the same kind and name added within the last minute is the same form sent twice: that one
 * is returned. Null, adding nothing, for anybody else.
 * The action then has the bot make the Discord role and channel of what carries them
 * (lib/discord.ts, `ensureGroupDiscord`).
 */
export async function addGroup(
  person: Person,
  { kind, byApplication }: Added,
  content: GroupContent,
  { leadEmail, hidden }: NewSettings = { leadEmail: null, hidden: false },
): Promise<(GroupPlace & { id: string; leadUnknown: boolean }) | null> {
  if (!isAdmin(person)) return null
  const led = hasLead({ kind, byApplication })
  const named =
    leadEmail && led
      ? await prisma.user.findUnique({ where: { email: leadEmail }, select: { id: true } })
      : null
  const leadUnknown = Boolean(leadEmail) && led && !named
  const leadId = named?.id ?? (led ? person.id : null)
  const { name } = content
  const twin = await prisma.group.findFirst({
    where: { kind, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { ...place, id: true },
  })
  if (twin) return { ...twin, leadUnknown }
  // A membership that begins without an application; the action gives the Discord role.
  const admitted = { status: 'member', decidedAt: new Date(), decidedById: person.id } as const
  const { id, slug } = await createAtFreeAddress(kind, name, (slug) =>
    prisma.group.create({
      data: {
        ...contentFields(content),
        name,
        kind,
        byApplication,
        listed: isProject(kind),
        slug,
        hidden,
        leadId,
        memberships: leadId ? { create: { userId: leadId, ...admitted } } : undefined,
      },
      select: { id: true, slug: true },
    }),
  )
  return { id, kind, slug, leadUnknown }
}

/**
 * Creates a group at the first free address its name gives: "Town halls" is town-halls, a
 * second one town-halls-2; never an address the hub keeps for its own pages (`isSlug`).
 * `create` writes the group at the address it is given.
 */
export async function createAtFreeAddress<Created>(
  kind: GroupKind,
  name: string,
  create: (slug: string) => Promise<Created>,
): Promise<Created> {
  const base = slugOf(name) || UNNAMED[kind]
  for (let n = 1; n <= 100; n++) {
    const slug = n === 1 ? base : `${base.slice(0, 56).replace(/-+$/, '')}-${n}`
    if (!isSlug(slug)) continue
    try {
      return await create(slug)
    } catch (error) {
      // P2002: the address is another group's, and the next is tried.
      if (!isCode(error, 'P2002')) throw error
    }
  }
  throw new Error(`No free address for a group named ${base}`)
}

/**
 * Rule 11: an admin sets a group's address, its lead, by the lead's email address (null: no
 * lead), and whether it is hidden (rule 14), of the three what it is given (lib/manage.ts,
 * `changed`). Whoever is newly named lead becomes a member of the group, whatever they were
 * in it before; a lead who is replaced stays one. What anybody joins, a quest nobody joins
 * and a vacancy have no lead (lib/kinds.ts, `hasLead`), and a quest nobody joins is never
 * hidden (rule 11). 'unknown-lead' if nobody has that address, 'address-taken' if another
 * group has the address, null for anybody but an admin: each changes nothing.
 */
export async function updateSettings(
  person: Person,
  groupId: string,
  { slug, leadEmail, hidden }: Partial<Settings>,
): Promise<GroupPlace | 'unknown-lead' | 'address-taken' | null> {
  if (!isAdmin(person)) return null
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { ...place, leadId: true, byApplication: true, enrolls: true },
  })
  if (!group) return null

  // Undefined: the lead stays who it is.
  let leadId: string | null | undefined
  if (leadEmail !== undefined && hasLead(group)) {
    const lead = leadEmail
      ? await prisma.user.findUnique({ where: { email: leadEmail }, select: { id: true } })
      : null
    if (leadEmail && !lead) return 'unknown-lead'
    leadId = lead?.id ?? null
  }
  // A membership that begins without an application; the action gives the Discord role.
  const admitted = leadId && leadId !== group.leadId ? admit(leadId, groupId, person.id) : []
  try {
    await prisma.$transaction([
      prisma.group.update({
        where: { id: groupId },
        data: { slug, leadId, hidden: group.enrolls === null ? hidden : undefined },
      }),
      ...admitted,
    ])
  } catch (error) {
    // P2002: the address is another group's. P2025: the group has just been removed.
    if (isCode(error, 'P2002')) return 'address-taken'
    if (isCode(error, 'P2025')) return null
    throw error
  }
  return { kind: group.kind, slug: slug ?? group.slug }
}

/**
 * Rule 11: an admin takes a group out of the hub, with all that hangs on it: its steps and
 * tasks, its memberships and applications, its members' progress, and a team's projects.
 * Returns its kind; null, removing nothing, for anybody else and for a quest nobody joins.
 * The action then has the bot delete its Discord role.
 */
export async function removeGroup(person: Person, groupId: string): Promise<GroupKind | null> {
  if (!isAdmin(person)) return null
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { kind: true, enrolls: true },
  })
  if (!group || group.enrolls !== null) return null
  await prisma.group.deleteMany({ where: { id: groupId } })
  return group.kind
}
