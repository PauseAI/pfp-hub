import type { GroupKind, MembershipStatus, Prisma } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, MANAGED, seesMemberContent, statusIn, visibleTo } from './rules'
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

/** A project's tasks in the order of its page; a task's number is its place in it, from 1. */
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
 * The places of a list of ids, in order, once `id` has moved `by` places up (below 0) or down,
 * as far as the list goes; null where that leaves it where it is, or it is not in the list.
 * They come sorted by id, so that two who move items of one list at the same moment, writing
 * them in this order, wait for each other instead of blocking each other for good.
 */
export function moved(
  ids: string[],
  id: string,
  by: number,
): { id: string; position: number }[] | null {
  const from = ids.indexOf(id)
  const to = Math.min(Math.max(from + by, 0), ids.length - 1)
  if (from < 0 || !Number.isSafeInteger(by) || to === from) return null
  const order = ids.filter((one) => one !== id)
  order.splice(to, 0, id)
  return order
    .map((one, index) => ({ id: one, position: index + 1 }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

// Rule 2: whether the person has marked a task for everyone done.
export const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Task$progressArgs

/**
 * A task as the pages show it (until 2026-12-10 a quest's step; the vault's item "consider
 * revamping projects so it's not project level quest vs collab but task level"): an event's day
 * as a day, whether it has passed (an event that has is no one's next task; a workshop never
 * has), whether it is done: of a task for everyone, for the person, who has marked it, or whose
 * action is "Connect Discord" and they have connected (rule 37); of any other, for all its
 * people. And whether it is optional: the task that connects Discord (Spec 14.2, 17), which is
 * no one's next task and counts for nothing in how far they are (`progressOf`).
 */
export type ShownTask<Row> = Omit<Row, 'day' | 'progress'> & {
  day: string | null
  past: boolean
  done: boolean
  optional: boolean
}

type TaskRow = {
  everyone: boolean
  done: boolean
  isEvent: boolean
  day: Date | null
  recordingUrl: string | null
  connectsDiscord: boolean
  progress: unknown[]
}

export function shownTask<Row extends TaskRow>(
  { progress, day, ...task }: Row,
  person: Person,
  today: string,
): ShownTask<Row> {
  const shown = { ...task, day: dayOfDate(day) }
  const connected = task.connectsDiscord && person.discordUserId !== null
  return {
    ...shown,
    past: hasPassed(shown, today),
    done: task.everyone ? progress.length > 0 || connected : task.done,
    optional: task.everyone && task.connectsDiscord,
  }
}

/**
 * How far a person is in a project's tasks for everyone (Spec 14.2): of those that are not
 * optional, how many they have done, and the first one they have not, whose day has not
 * passed: their next task. So Get started is done without its task that connects Discord: on
 * its card ("Start here", "Up next"), in its page's facts and list, and on a task's page
 * ("Next"). The tasks for one or several people count for nothing here.
 */
export function progressOf<
  Task extends { everyone: boolean; done: boolean; past: boolean; optional: boolean },
>(tasks: Task[]): { done: number; of: number; next: Task | undefined } {
  const counted = tasks.filter((task) => task.everyone && !task.optional)
  return {
    done: counted.filter((task) => task.done).length,
    of: counted.length,
    next: counted.find((task) => !task.done && !task.past),
  }
}

/** What `shownTask` asks of a task, besides the person's own progress. */
export const taskState = {
  everyone: true,
  done: true,
  isEvent: true,
  day: true,
  recordingUrl: true,
  connectsDiscord: true,
} satisfies Prisma.TaskSelect

export type GroupPage = GroupSummary & {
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

/** A project's events: its tasks for everyone that are one, for its next event's day. */
const EVENTS = {
  where: { everyone: true, isEvent: true },
  select: { isEvent: true, day: true },
} satisfies Prisma.Group$tasksArgs

/** Every group the person may see, or those of one kind, by name: the public content. */
export async function listGroups(person: Person, kind?: GroupKind): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { kind, ...visibleTo(person) },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      tasks: EVENTS,
    },
  })
  const today = hubToday()
  return groups.map(({ _count, memberships, tasks, ...group }) => ({
    ...group,
    nextEvent: nextEventOf(
      tasks.map((task) => ({ ...task, day: dayOfDate(task.day) })),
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
      tasks: EVENTS,
    },
  })
  if (!group) return null
  const { instructions, resources, discordChannelId, _count, memberships, tasks, ...rest } = group
  const { leadId, creatorId, team, managers, ...page } = rest
  const managed = { kind: page.kind, leadId, creatorId, team, managers }
  const membership = statusIn(page, memberships)
  const manages = canManage(person, managed)
  const today = hubToday()
  return {
    ...page,
    nextEvent: nextEventOf(
      tasks.map((task) => ({ ...task, day: dayOfDate(task.day) })),
      today,
    ),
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
