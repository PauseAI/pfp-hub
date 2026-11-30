import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { isTeam, PROJECTS, TEAMS } from '@/lib/kinds'
import { signal } from '@/lib/live'
import type { Person } from './people'
import { prisma } from './prisma'
import { hasMessaging, inHub, managedBy, visibleTo, withMessaging } from './rules'

// Messaging (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// rules 55 and 56 of data/rules.ts): the channels of teams and projects, and what is written
// in them. Every function asks first whether the person has messaging (rule 55: in the hub,
// and its switch), and a channel only by its group, as the person stands to it at that moment
// (rule 56): nothing is kept of who is in a channel, so that leaving, being removed, a hidden
// group and a project's end hold at the next read and the next write.
//
// A channel is named by its group's id, which is its address too (lib/links.ts,
// `channelPath`): the address still opens after the group's own was changed (M 23). Its row in
// `conversations` is made with its first message. Whatever is written says so to whoever has
// the channel on a page (lib/live.ts, `signal`; M 24).

/** M 4: what has a channel: a team or a project that people are members of. */
const WITH_CHANNEL = {
  kind: { in: [...PROJECTS, ...TEAMS] },
  enrolls: null,
  template: false,
} satisfies Prisma.GroupWhereInput

/** M 4.1: being in a group's channel, as a filter on groups: its member, or its lead. */
const inIt = (person: Person) =>
  ({
    OR: [{ memberships: { some: { userId: person.id, status: 'member' } } }, { leadId: person.id }],
  }) satisfies Prisma.GroupWhereInput

/**
 * Rule 56: the groups whose channel the person opens, reads and writes in: of those they may
 * see at all (14: a hidden one only whoever manages it), the ones they are in or manage.
 */
function opens(person: Person): Prisma.GroupWhereInput {
  // Prisma passes nothing for an empty filter among others, and an admin's `managedBy` is one:
  // they open every channel (5).
  if (person.isAdmin) return WITH_CHANNEL
  return { AND: [WITH_CHANNEL, visibleTo(person), { OR: [inIt(person), managedBy(person)] }] }
}

/**
 * Rule 56: the groups whose channel stands in the person's list (M 4.1): the ones they are in,
 * not those they only manage (M 4.2), and no project that has ended (M 4.5).
 */
function listed(person: Person): Prisma.GroupWhereInput {
  return { AND: [WITH_CHANNEL, visibleTo(person), inIt(person), { ended: null }] }
}

/** A channel in a list: its address, its group's name, and whether that is a team's or a project's. */
export type Channel = { id: string; name: string; team: boolean }

/** A message as a page shows it. */
export type ShownMessage = {
  id: string
  text: string
  at: Date
  /** `inHub`: their profile opens (rule 6); not of whoever was taken out since (M 4.4). */
  author: { id: string; name: string; inHub: boolean }
}

export type ChannelPage = Channel & {
  /** For the way to its group's page (lib/links.ts, `groupPath`). */
  kind: GroupKind
  slug: string
  /** How many are in it (M 4.1): of its group's members and its lead, whoever has messaging. */
  people: number
  /** Its project has ended: nobody sends (M 4.5). */
  ended: boolean
  /** Its newest messages, `NEWEST` at most, in the order they were written. */
  messages: ShownMessage[]
}

/**
 * How many of a channel's messages a page shows: its newest. Earlier ones come on demand once
 * a conversation opens as M 13 says, which no page does yet.
 */
export const NEWEST = 100

/**
 * Rule 56: the channels in the person's list, by name: of the teams and projects they are a
 * member of or lead. None for whoever has no messaging (rule 55).
 */
export async function listChannels(person: Person): Promise<Channel[]> {
  if (!hasMessaging(person)) return []
  const groups = await prisma.group.findMany({
    where: listed(person),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, kind: true, name: true },
  })
  return groups.map(({ id, kind, name }) => ({ id, name, team: isTeam(kind) }))
}

/**
 * Rule 56: the channel of the group with this id, with its newest messages; null for whoever
 * may not open it, has no messaging (rule 55), or names a group that has none.
 */
export async function getChannel(person: Person, id: string): Promise<ChannelPage | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, kind: true, name: true, slug: true, ended: true },
  })
  if (!group) return null
  const [people, newest] = await Promise.all([
    prisma.user.count({
      where: {
        AND: [
          withMessaging(),
          {
            OR: [
              { memberships: { some: { groupId: id, status: 'member' } } },
              { ledGroups: { some: { id } } },
            ],
          },
        ],
      },
    }),
    prisma.message.findMany({
      where: { conversation: { groupId: id } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: NEWEST,
      select: {
        id: true,
        text: true,
        createdAt: true,
        author: { select: { id: true, name: true, standing: true } },
      },
    }),
  ])
  return {
    id: group.id,
    name: group.name,
    team: isTeam(group.kind),
    kind: group.kind,
    slug: group.slug,
    people,
    ended: group.ended !== null,
    messages: newest.reverse().map(({ id, text, createdAt, author }) => ({
      id,
      text,
      at: createdAt,
      author: { id: author.id, name: author.name, inHub: inHub(author) },
    })),
  }
}

/**
 * Rule 56: writes the person's message into the channel of the group with this id, and says so
 * to whoever has it on a page. `text` is what the box held, read by `readMessage`
 * (lib/messages.ts): none is nothing to send. 'ended' in a project that has ended (M 4.5), and
 * null for whoever may not write there (rules 55, 56): nothing is stored.
 */
export async function sendMessage(
  person: Person,
  id: string,
  text: string,
): Promise<'sent' | 'ended' | null> {
  if (!hasMessaging(person) || !text) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, ended: true },
  })
  if (!group) return null
  if (group.ended) return 'ended'
  const conversation = await conversationOf(group.id)
  await prisma.message.create({
    data: { conversationId: conversation.id, authorId: person.id, text },
  })
  signal(group.id)
  return 'sent'
}

/**
 * The row of a group's channel, made here where it has none. Two first messages at one moment
 * both make it, and one of them fails on `group_id`, which is unique: that one reads it.
 */
async function conversationOf(groupId: string): Promise<{ id: string }> {
  const where = { groupId }
  const select = { id: true }
  const there = await prisma.conversation.findUnique({ where, select })
  if (there) return there
  try {
    return await prisma.conversation.create({ data: where, select })
  } catch (error) {
    const taken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
    if (!taken) throw error
    return prisma.conversation.findUniqueOrThrow({ where, select })
  }
}

/**
 * M 24: what the person's page is told of when it changes: the channels in their list, and the
 * one their page has open (`open`, its group's id), if they may open it. Null for whoever has
 * no messaging (rule 55).
 */
export async function listWatched(person: Person, open: string | null): Promise<string[] | null> {
  if (!hasMessaging(person)) return null
  const groups = await prisma.group.findMany({
    where: open ? { OR: [listed(person), { id: open, ...opens(person) }] } : listed(person),
    select: { id: true },
  })
  return groups.map(({ id }) => id)
}
