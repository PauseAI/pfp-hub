import type { GroupKind, MembershipStatus, Prisma, Step } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import {
  canManage,
  IN_COMMUNITY,
  inHub,
  MANAGED,
  seesMemberContent,
  statusIn,
  visibleTo,
} from './rules'
import { dayOfDate, hasPassed, hubToday, nextEventOf } from '@/lib/days'

// Rule 1: what anyone signed in may read of a group.
const publicFields = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  description: true,
  expectations: true,
  /** What its apply page asks (lib/applications.ts). */
  questions: true,
  commitment: true,
  place: true,
  zip: true,
  /** How one gets in (lib/kinds.ts): by application or with one click, or nobody joins it. */
  byApplication: true,
  enrolls: true,
  /** A project: among the national projects; its team's; how it ended, if it has. */
  listed: true,
  teamId: true,
  ended: true,
  /** Only those who manage a hidden group see it at all (rule 14). */
  hidden: true,
  lead: { select: { id: true, name: true } },
} satisfies Prisma.GroupSelect

// Rule 3: what a group keeps for its members.
const memberFields = {
  instructions: true,
  resources: true,
  discordChannelId: true,
} satisfies Prisma.GroupSelect

const sizeAndOwnStatus = (person: Person) =>
  ({
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true } },
  }) satisfies Prisma.GroupSelect

export type GroupSummary = Prisma.GroupGetPayload<{ select: typeof publicFields }> & {
  /** The day of its next event (lib/days.ts, `nextEventOf`); null for none. */
  nextEvent: string | null
  memberCount: number
  /** The person's own status in it. */
  membership: MembershipStatus | null
}

/** A group's steps in the order of its page; a step's number is its place in it, from 1. */
export const stepOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.StepOrderByWithRelationInput[]

/** A collab's tasks in the order of its page. */
export const taskOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.TaskOrderByWithRelationInput[]

/** A task's steps in the order of its page. */
export const taskStepOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.TaskStepOrderByWithRelationInput[]

/** A task's people in the order they got it (rule 36), wherever they are listed. */
export const taskPeopleOrder = [
  { createdAt: 'asc' },
  { userId: 'asc' },
] satisfies Prisma.TaskPersonOrderByWithRelationInput[]

/** A team's roles by name, wherever they are listed (rule 53): nothing reorders them. */
export const roleOrder = [
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.RoleOrderByWithRelationInput[]

/**
 * Rule 53: who holds a role is a member of its team. `ending` (data/memberships.ts) takes a
 * role from whoever is one no more, and a read asks it all the same, as `MANAGED` does of a
 * project's managers.
 */
export const HOLDS = { membership: { status: 'member' } } satisfies Prisma.RoleHolderWhereInput

/**
 * The places of a list of ids, in order, once `id` has moved one place up (`by` -1) or down
 * (1); null where it is at that end already, or not in the list. They come sorted by id, so
 * that two who move items of one list at the same moment, writing them in this order, wait for
 * each other instead of blocking each other for good.
 */
export function moved(
  ids: string[],
  id: string,
  by: -1 | 1,
): { id: string; position: number }[] | null {
  const from = ids.indexOf(id)
  const to = from + by
  if (from < 0 || to < 0 || to >= ids.length) return null
  const order = [...ids]
  order[from] = order[to]
  order[to] = id
  return order
    .map((one, index) => ({ id: one, position: index + 1 }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

// Rule 2: whether the person has marked a step done.
export const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Step$progressArgs

/**
 * A step as the pages show it: an event's day as a day, whether it has passed (an event that
 * has is no one's next step; a workshop never has), whether it is done for the person: they
 * have marked it, or its action is "Connect Discord" and they have connected (rule 37), and
 * whether it is optional: the step that connects Discord (Spec 14.2, 17), which is no one's
 * next step and counts for nothing in how far they are (`progressOf`).
 */
export type ShownStep<Row> = Omit<Row, 'day' | 'progress'> & {
  day: string | null
  past: boolean
  done: boolean
  optional: boolean
}

type StepRow = {
  isEvent: boolean
  day: Date | null
  recordingUrl: string | null
  connectsDiscord: boolean
  progress: unknown[]
}

export function shownStep<Row extends StepRow>(
  { progress, day, ...step }: Row,
  person: Person,
  today: string,
): ShownStep<Row> {
  const shown = { ...step, day: dayOfDate(day) }
  const connected = step.connectsDiscord && person.discordUserId !== null
  return {
    ...shown,
    past: hasPassed(shown, today),
    done: progress.length > 0 || connected,
    optional: step.connectsDiscord,
  }
}

/**
 * How far a person is in a quest (Spec 14.2): of its steps that are not optional, how many
 * they have done, and the first one they have not, whose day has not passed: their next step.
 * So Get started is done without its step that connects Discord: on its card ("Start here",
 * "Up next"), in its page's facts and list, and on a step's page ("Next").
 */
export function progressOf<Step extends { done: boolean; past: boolean; optional: boolean }>(
  steps: Step[],
): { done: number; of: number; next: Step | undefined } {
  const counted = steps.filter((step) => !step.optional)
  return {
    done: counted.filter((step) => step.done).length,
    of: counted.length,
    next: counted.find((step) => !step.done && !step.past),
  }
}

/** What `shownStep` asks of a step, besides the person's own progress. */
export const stepState = {
  isEvent: true,
  day: true,
  recordingUrl: true,
  connectsDiscord: true,
} satisfies Prisma.StepSelect

/**
 * Rule 30: whether the person is in a local community: the quest that comes with one is
 * theirs then, as Get started is everyone's.
 */
export async function inCommunity(person: Person): Promise<boolean> {
  if (!inHub(person)) return false
  return (await prisma.membership.count({ where: { userId: person.id, ...IN_COMMUNITY } })) > 0
}

export type GroupPage = GroupSummary & {
  /** Each with whether the person has marked it done. */
  steps: ShownStep<Step & { progress: unknown[] }>[]
  canManage: boolean
  /** Rule 17: an admin who is no member of what is joined by application joins it at once. */
  canJoin: boolean
  /** The applications that wait (Spec 18); null unless the person manages the group. */
  waiting: number | null
  /** Null unless the person is a member or manages the group; a vacancy keeps nothing for them. */
  memberContent: Prisma.GroupGetPayload<{ select: typeof memberFields }> | null
}

/** Rule 4: how many applications wait in each of these groups. */
export async function countWaiting(groupIds: string[]): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const counts = await prisma.membership.groupBy({
    by: ['groupId'],
    where: { groupId: { in: groupIds }, status: 'pending' },
    _count: true,
  })
  return new Map(counts.map(({ groupId, _count }) => [groupId, _count]))
}

/** Every group the person may see, or those of one kind, by name: the public content. */
export async function listGroups(person: Person, kind?: GroupKind): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { kind, ...visibleTo(person) },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      steps: { where: { isEvent: true }, select: { isEvent: true, day: true } },
    },
  })
  const today = hubToday()
  return groups.map(({ _count, memberships, steps, ...group }) => ({
    ...group,
    nextEvent: nextEventOf(
      steps.map((step) => ({ ...step, day: dayOfDate(step.day) })),
      today,
    ),
    memberCount: _count.memberships,
    membership: statusIn(group, memberships),
  }))
}

/**
 * One group, of any kind: the public content, and for members what the group keeps for them.
 * What an apply form is read against (app/projects/actions.ts), and the page of the one
 * vacancy that has one (app/teams/lead). A project's page is `getProject` (data/projects.ts),
 * a team's `getTeam` (data/teams.ts).
 */
export async function getGroup(person: Person, slug: string): Promise<GroupPage | null> {
  const group = await prisma.group.findFirst({
    where: { slug, ...visibleTo(person) },
    select: {
      ...publicFields,
      ...memberFields,
      ...sizeAndOwnStatus(person),
      ...MANAGED,
      steps: { orderBy: stepOrder, include: { progress: ownProgress(person) } },
    },
  })
  if (!group) return null
  const { instructions, resources, discordChannelId, _count, memberships, steps, ...rest } = group
  const { leadId, creatorId, team, managers, ...page } = rest
  const managed = { kind: page.kind, leadId, creatorId, team, managers }
  const membership = statusIn(page, memberships)
  const manages = canManage(person, managed)
  const today = hubToday()
  const shown = steps.map((step) => shownStep(step, person, today))
  return {
    ...page,
    nextEvent: nextEventOf(shown, today),
    steps: shown,
    memberCount: _count.memberships,
    membership,
    canManage: manages,
    canJoin:
      person.isAdmin && page.byApplication && page.kind !== 'vacancy' && membership !== 'member',
    waiting: manages ? ((await countWaiting([page.id])).get(page.id) ?? 0) : null,
    memberContent:
      page.kind !== 'vacancy' && seesMemberContent(person, managed, membership)
        ? { instructions, resources, discordChannelId }
        : null,
  }
}
