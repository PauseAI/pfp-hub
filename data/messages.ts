import { Prisma, type GroupKind } from '@/generated/prisma/client'
import { env } from '@/lib/env'
import { isTeam, PROJECTS, TEAMS } from '@/lib/kinds'
import { personTopic, signal } from '@/lib/live'
import { placeOf } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { hasMessaging, inHub, managedBy, visibleTo, withMessaging } from './rules'

// Messaging (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// rules 55 to 57 of data/rules.ts): the channels of teams and projects, the direct messages
// (DMs) between two people, what is written in them, and how far each person has read each.
// Every function asks first whether the person has messaging (rule 55: in the hub, and its
// switch), a channel only by its group, as the person stands to it at that moment (rule 56),
// and a DM by its two people alone (rule 57): nothing is kept of who is in a channel, so that
// leaving, being removed, a hidden group and a project's end hold at the next read and the
// next write.
//
// A channel is named by its group's id, which is its address too (lib/links.ts,
// `channelPath`): the address still opens after the group's own was changed (M 23). A DM is
// named by the other person's id (`dmPath`). Either's row in `conversations` is made with its
// first message. Whatever is written says so to whoever has it on a page (lib/live.ts,
// `signal`; M 24): a channel by its group's id, a DM to each of its two people.
//
// What is unread (M 7, 12): of a conversation in the person's list, every message by somebody
// else written after the later of two moments: how far they have read it (`read_marks`, which
// their browser writes: `markRead`), and the moment from which it counts for them, the latest
// of when they became a member of its group (`memberships.member_since`), when they got into
// the hub (`users.accepted_at`), when the switch gave them messaging (`users.messaging_from`:
// `noteSwitch`) and, of a channel, when its group or its team was last shown again after it
// was hidden (`groups.shown_at`). The database notes the first and the last itself (the
// migration `dms_and_reads`). A channel that somebody only manages counts nothing for them
// (M 4.2), nor does one of a project that has ended (M 4.5).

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

/** Rule 57: a DM's two people as its row has them, the one whose id sorts first in `first`. */
function pairOf(one: string, other: string) {
  return one < other ? { firstId: one, secondId: other } : { firstId: other, secondId: one }
}

/** Rule 57: the DMs of the person, as a filter on conversations. */
const dmsOf = (person: Person) =>
  ({
    OR: [{ firstId: person.id }, { secondId: person.id }],
  }) satisfies Prisma.ConversationWhereInput

/** The latest of some moments; none where none is given. */
function latest(...moments: (Date | null | undefined)[]): Date | null {
  const given = moments.filter((moment): moment is Date => moment instanceof Date)
  return given.length > 0 ? new Date(Math.max(...given.map((moment) => moment.getTime()))) : null
}

/** M 7: from when everything counts for the person, of whatever is theirs: the hub and the switch. */
const countsFrom = (person: Person) => latest(person.acceptedAt, person.messagingFrom)

/** A conversation in the person's list, as the list shows it (the prototype's Spec 9). */
export type Row = {
  /** What its address names (lib/links.ts): a channel's group, a DM's other person. */
  id: string
  kind: 'team' | 'project' | 'dm'
  /** The group's name, or the other person's. */
  name: string
  /** Its newest message: by whom (`mine`: by the reader), and what it says. */
  last: { author: string; mine: boolean; text: string; at: Date } | null
  /** How many messages in it count as unread for the reader (M 7, 12). */
  unread: number
}

/**
 * The person's list (M 4.1, 5; the prototype's Spec 9 and its Uncertain choice 10): the
 * channels of their teams and of their projects, by name, and their DMs that have a message,
 * the newest first.
 */
export type ConversationList = { teams: Row[]; projects: Row[]; dms: Row[] }

/** A message as a page shows it. */
export type ShownMessage = {
  id: string
  text: string
  at: Date
  /** `inHub`: their profile opens (rule 6); not of whoever was taken out since (M 4.4). */
  author: { id: string; name: string; inHub: boolean }
}

/** What a page shows of a conversation's messages (M 13). */
type Shown = {
  /** Its newest messages, or those from the one the address names (`from`), in the order written. */
  messages: ShownMessage[]
  /** The message from which "Show earlier messages" shows; none: there is nothing earlier. */
  earlier: string | null
  /**
   * Up to when it counts as read for the reader (M 7, 12), as the page is rendered: the New
   * line stands above the first message after it that somebody else wrote. None where nothing
   * in it counts for them (M 4.2, 4.5).
   */
  readUpTo: Date | null
}

/** A channel in a list, and on its page: its address, its group's name, a team's or a project's. */
export type Channel = { id: string; name: string; team: boolean }

export type ChannelPage = Channel &
  Shown & {
    /** For the way to its group's page (lib/links.ts, `groupPath`). */
    kind: GroupKind
    slug: string
    /** How many are in it (M 4.1): of its group's members and its lead, whoever has messaging. */
    people: number
    /** Its project has ended: nobody sends (M 4.5). */
    ended: boolean
  }

export type DmPage = Shown & {
  /** The other person: their town shows on a DM without a message, and their profile opens while they are in the hub (rule 6). */
  other: { id: string; name: string; town: string | null; inHub: boolean }
  /** Whether the person may write here: the other has messaging (rule 57). */
  writes: boolean
}

/**
 * How many of a conversation's messages a page shows: its newest (M 13), among which its
 * first unread one, unless more came since; and how many more "Show earlier messages" shows.
 */
export const NEWEST = 100
/** What a page shows at most from a message on: of a long way back, the newest so many. */
const FROM_AT_MOST = 1000

/** What a message is read with. */
const SHOWN = {
  id: true,
  text: true,
  createdAt: true,
  author: { select: { id: true, name: true, standing: true } },
} satisfies Prisma.MessageSelect

/** The order of a conversation: the newest first, as its messages are read from the end. */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.MessageOrderByWithRelationInput[]

/**
 * M 13: the messages of the conversation that a page shows, its newest `NEWEST`, or from the
 * message with the id `from` on, and where "Show earlier messages" would show from.
 */
async function shownOf(
  conversationId: string | null,
  from: string | null,
): Promise<Pick<Shown, 'messages' | 'earlier'>> {
  if (!conversationId) return { messages: [], earlier: null }
  const start = from
    ? await prisma.message.findFirst({
        where: { id: from, conversationId },
        select: { createdAt: true },
      })
    : null
  const newest = await prisma.message.findMany({
    where: { conversationId, ...(start && { createdAt: { gte: start.createdAt } }) },
    orderBy: NEWEST_FIRST,
    take: start ? FROM_AT_MOST : NEWEST,
    select: SHOWN,
  })
  const first = newest.at(-1)
  const before = first
    ? await prisma.message.findMany({
        where: {
          conversationId,
          OR: [
            { createdAt: { lt: first.createdAt } },
            { createdAt: first.createdAt, id: { lt: first.id } },
          ],
        },
        orderBy: NEWEST_FIRST,
        take: NEWEST,
        select: { id: true },
      })
    : []
  return {
    messages: newest.reverse().map(({ id, text, createdAt, author }) => ({
      id,
      text,
      at: createdAt,
      author: { id: author.id, name: author.name, inHub: inHub(author) },
    })),
    earlier: before.at(-1)?.id ?? null,
  }
}

/** What the database says of each conversation of a list (M 7, 12): how far it counts as read, how much is unread, its newest message. */
type Standing = {
  id: string
  groupId: string | null
  otherId: string | null
  readUpTo: Date | null
  unread: number
  text: string | null
  at: Date | null
  authorId: string | null
  authorName: string | null
}

/**
 * M 7 and 12, for the conversations that `which` picks of those in the person's list (a channel
 * that stands in it, or a DM of theirs: the caller holds that): up to when each counts as read
 * for them, how many messages by somebody else came after, and its newest message. The moment
 * from which a conversation counts is the latest of what `countsFrom` and the module's head
 * say; how far they read it, their read mark.
 */
function standingsOf(person: Person, which: Prisma.Sql): Promise<Standing[]> {
  const me = person.id
  // Where none of them is known, all of it counts: from the beginning.
  const read = Prisma.sql`coalesce(greatest(r.up_to, m.member_since, g.shown_at, t.shown_at, ${countsFrom(person)}::timestamptz), 'epoch')`
  return prisma.$queryRaw<Standing[]>`
    SELECT c.id, c.group_id AS "groupId",
      CASE WHEN c.group_id IS NULL THEN
        CASE WHEN c.first_id = ${me} THEN c.second_id ELSE c.first_id END
      END AS "otherId",
      ${read} AS "readUpTo",
      (SELECT count(*)::int FROM messages x
        WHERE x.conversation_id = c.id AND x.author_id <> ${me} AND x.created_at > ${read}) AS unread,
      newest.text, newest.created_at AS at, newest.author_id AS "authorId", newest.name AS "authorName"
    FROM conversations c
    LEFT JOIN groups g ON g.id = c.group_id
    LEFT JOIN groups t ON t.id = g.team_id
    LEFT JOIN memberships m ON m.group_id = c.group_id AND m.user_id = ${me} AND m.status = 'member'
    LEFT JOIN read_marks r ON r.conversation_id = c.id AND r.user_id = ${me}
    LEFT JOIN LATERAL (
      SELECT x.text, x.created_at, x.author_id, u.name FROM messages x
      JOIN users u ON u.id = x.author_id
      WHERE x.conversation_id = c.id
      ORDER BY x.created_at DESC, x.id DESC LIMIT 1
    ) newest ON true
    WHERE ${which}`
}

/** A conversation's newest message, as a list shows it. */
function lastOf(person: Person, standing: Standing | undefined): Row['last'] {
  if (!standing?.at || standing.text === null) return null
  return {
    author: standing.authorName ?? '',
    mine: standing.authorId === person.id,
    text: standing.text,
    at: standing.at,
  }
}

/**
 * Rules 56 and 57: the person's list (M 4.1, 5; the prototype's Spec 9): the channels of the
 * teams and projects they are a member of or lead, by name, and their DMs that have a
 * message, the newest first; each with its newest message and how much of it is unread. Null
 * for whoever has no messaging (rule 55).
 */
export async function listConversations(person: Person): Promise<ConversationList | null> {
  if (!hasMessaging(person)) return null
  const list: ConversationList = { teams: [], projects: [], dms: [] }
  const groups = await prisma.group.findMany({
    where: listed(person),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, kind: true, name: true },
  })
  const ids = groups.map(({ id }) => id)
  const standings = await standingsOf(
    person,
    Prisma.sql`c.group_id = ANY(${ids}::text[]) OR c.first_id = ${person.id} OR c.second_id = ${person.id}`,
  )
  const ofGroup = new Map(standings.map((standing) => [standing.groupId, standing]))
  for (const { id, kind, name } of groups) {
    const standing = ofGroup.get(id)
    const row: Row = {
      id,
      kind: isTeam(kind) ? 'team' : 'project',
      name,
      last: lastOf(person, standing),
      unread: standing?.unread ?? 0,
    }
    ;(row.kind === 'team' ? list.teams : list.projects).push(row)
  }
  const dms = standings.filter((standing) => standing.otherId && standing.at)
  const others = await prisma.user.findMany({
    where: { id: { in: dms.map(({ otherId }) => otherId!) } },
    select: { id: true, name: true },
  })
  const names = new Map(others.map(({ id, name }) => [id, name]))
  list.dms = dms
    .sort((a, b) => b.at!.getTime() - a.at!.getTime())
    .map((standing) => ({
      id: standing.otherId!,
      kind: 'dm' as const,
      name: names.get(standing.otherId!) ?? '',
      last: lastOf(person, standing),
      unread: standing.unread,
    }))
  return list
}

/**
 * Rule 56: the channel of the group with this id, with its newest messages, or those from the
 * message `from` on (M 13), and up to when it counts as read for the person (M 7, 12); null
 * for whoever may not open it, has no messaging (rule 55), or names a group that has none.
 */
export async function getChannel(
  person: Person,
  id: string,
  from: string | null = null,
): Promise<ChannelPage | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: {
      id: true,
      kind: true,
      name: true,
      slug: true,
      ended: true,
      conversation: { select: { id: true } },
    },
  })
  if (!group) return null
  const conversationId = group.conversation?.id ?? null
  const inList =
    conversationId !== null &&
    (await prisma.group.count({ where: { AND: [{ id }, listed(person)] } })) > 0
  const [people, shown, standings] = await Promise.all([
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
    shownOf(conversationId, from),
    inList ? standingsOf(person, Prisma.sql`c.id = ${conversationId}`) : [],
  ])
  return {
    id: group.id,
    name: group.name,
    team: isTeam(group.kind),
    kind: group.kind,
    slug: group.slug,
    people,
    ended: group.ended !== null,
    ...shown,
    readUpTo: standings[0]?.readUpTo ?? null,
  }
}

/** Rule 57: whether the person may begin or go on with a DM with `other`: both have messaging. */
function writesTo(person: Person, other: Pick<Person, 'id' | 'standing' | 'isAdmin' | 'email'>) {
  return other.id !== person.id && hasMessaging(person) && hasMessaging(other)
}

/**
 * Rule 57: the DM of the person with the person whose id this is, with its newest messages, or
 * those from the message `from` on (M 13), and up to when it counts as read for them (M 7,
 * 12). A DM without a message opens with anybody who has messaging, for its first; one that
 * has messages opens for either of its two people who has messaging, who writes there while
 * the other has it too. Null for anybody else, and for oneself.
 */
export async function getDm(
  person: Person,
  otherId: string,
  from: string | null = null,
): Promise<DmPage | null> {
  if (!hasMessaging(person) || otherId === person.id) return null
  const other = await prisma.user.findUnique({
    where: { id: otherId },
    select: {
      id: true,
      name: true,
      zip: true,
      state: true,
      standing: true,
      isAdmin: true,
      email: true,
    },
  })
  if (!other) return null
  const conversation = await prisma.conversation.findUnique({
    where: { firstId_secondId: pairOf(person.id, other.id) },
    select: { id: true },
  })
  const writes = writesTo(person, other)
  if (!conversation && !writes) return null
  const [shown, standings] = await Promise.all([
    shownOf(conversation?.id ?? null, from),
    conversation ? standingsOf(person, Prisma.sql`c.id = ${conversation.id}`) : [],
  ])
  return {
    other: {
      id: other.id,
      name: other.name,
      // Rule 6: what everyone in the hub reads of whoever is in it.
      town: inHub(other) ? placeOf(other) : null,
      inHub: inHub(other),
    },
    writes,
    ...shown,
    readUpTo: standings[0]?.readUpTo ?? null,
  }
}

/**
 * What came of a message that was sent: `sent` (also one that had come before, and is stored
 * once: M 14), `ended` in a project that has ended (M 4.5), `minute` and `day` where one of the
 * limits of M 14 refuses it, and null where the person may not write there (rules 55 to 57).
 * Nothing but `sent` stores anything.
 */
export type Sent = 'sent' | 'ended' | 'minute' | 'day' | null

/**
 * M 14: what one person sends at most, which nobody meets in normal use: messages in a minute,
 * and DMs begun in a day. Both are counted in the database.
 */
export const LIMITS = { perMinute: 30, dmsPerDay: 50 }

/**
 * Writes a message into the conversation with this id (or the one `make` makes, for a first
 * message), by the person, under the id `key` that its box made (M 14: a message that arrives
 * twice is stored once), as read by them up to it, since they see where they wrote it (M 12).
 */
async function write(
  person: Person,
  conversation: () => Promise<{ id: string }>,
  text: string,
  key: string,
): Promise<'sent' | 'minute' | null> {
  const sent = await prisma.message.findUnique({
    where: { id: key },
    select: { authorId: true },
  })
  if (sent) return sent.authorId === person.id ? 'sent' : null
  const lately = await prisma.message.count({
    where: { authorId: person.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
  })
  if (lately >= LIMITS.perMinute) return 'minute'
  const { id: conversationId } = await conversation()
  try {
    const message = await prisma.message.create({
      data: { id: key, conversationId, authorId: person.id, text },
      select: { createdAt: true },
    })
    await readUpTo(person.id, conversationId, message.createdAt)
  } catch (error) {
    // Twice at one moment: the other one stored it.
    if (!isTaken(error)) throw error
    const there = await prisma.message.findUnique({
      where: { id: key },
      select: { authorId: true },
    })
    return there?.authorId === person.id ? 'sent' : null
  }
  return 'sent'
}

/** A unique value that somebody else wrote at the same moment (Prisma's P2002). */
function isTaken(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/**
 * Rule 56: writes the person's message into the channel of the group with this id, and says so
 * to whoever has it on a page. `text` is what the box held, read by `readMessage`, and `key` the
 * id its box made for it (lib/messages.ts; a new one where none is given): no text is nothing
 * to send. What came of it: `Sent`.
 */
export async function sendMessage(
  person: Person,
  id: string,
  text: string,
  key: string = crypto.randomUUID(),
): Promise<Sent> {
  if (!hasMessaging(person) || !text) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, ended: true },
  })
  if (!group) return null
  if (group.ended) return 'ended'
  const sent = await write(person, () => conversationOf({ groupId: group.id }), text, key)
  if (sent === 'sent') signal(group.id)
  return sent
}

/**
 * Rule 57: writes the person's message into their DM with the person whose id this is, which
 * its first message begins, and says so to both. As `sendMessage`; null where either has no
 * messaging. Beginning a DM counts against the person's limit of a day (M 14).
 */
export async function sendDm(
  person: Person,
  otherId: string,
  text: string,
  key: string = crypto.randomUUID(),
): Promise<Sent> {
  if (!hasMessaging(person) || !text) return null
  const other = await prisma.user.findUnique({
    where: { id: otherId },
    select: { id: true, standing: true, isAdmin: true, email: true },
  })
  if (!other || !writesTo(person, other)) return null
  const pair = pairOf(person.id, other.id)
  const there = await prisma.conversation.findUnique({
    where: { firstId_secondId: pair },
    select: { id: true },
  })
  if (!there && (await dmsBegunToday(person)) >= LIMITS.dmsPerDay) return 'day'
  const sent = await write(
    person,
    () => (there ? Promise.resolve(there) : conversationOf(pair)),
    text,
    key,
  )
  if (sent === 'sent') for (const id of [person.id, other.id]) signal(personTopic(id))
  return sent
}

/** M 14: how many DMs the person began in the last 24 hours: whose first message is theirs. */
async function dmsBegunToday(person: Person): Promise<number> {
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM conversations c
    WHERE c.group_id IS NULL AND (c.first_id = ${person.id} OR c.second_id = ${person.id})
      AND c.created_at > now() - interval '1 day'
      AND (SELECT author_id FROM messages x WHERE x.conversation_id = c.id
           ORDER BY x.created_at, x.id LIMIT 1) = ${person.id}`
  return count
}

/**
 * The row of a channel (its group's id) or a DM (its two people, `pairOf`), made here where it
 * has none. Two first messages at one moment both make it, and one of them fails on what is
 * unique: that one reads it.
 */
async function conversationOf(
  where: { groupId: string } | { firstId: string; secondId: string },
): Promise<{ id: string }> {
  const unique = 'groupId' in where ? where : { firstId_secondId: where }
  const select = { id: true }
  const there = await prisma.conversation.findUnique({ where: unique, select })
  if (there) return there
  try {
    return await prisma.conversation.create({ data: where, select })
  } catch (error) {
    if (!isTaken(error)) throw error
    return prisma.conversation.findUniqueOrThrow({ where: unique, select })
  }
}

/** Notes that the person has read the conversation up to `upTo`, never back (M 12). */
async function readUpTo(userId: string, conversationId: string, upTo: Date): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO read_marks (user_id, conversation_id, up_to)
    VALUES (${userId}, ${conversationId}, ${upTo})
    ON CONFLICT (user_id, conversation_id)
    DO UPDATE SET up_to = greatest(read_marks.up_to, excluded.up_to)`
}

/**
 * M 12: the person has read the conversation of the message with this id up to it: their
 * browser says so of the newest message that stood on their screen while the page was in front
 * (components/messages/conversation.tsx). Only of a conversation in their list (rules 56 and 57): a
 * channel that they only manage, or of a project that has ended, counts nothing for them. False
 * where nothing was noted.
 */
export async function markRead(person: Person, messageId: string): Promise<boolean> {
  if (!hasMessaging(person)) return false
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      conversation: { OR: [{ group: listed(person) }, ...dmsOf(person).OR] },
    },
    select: { conversationId: true, createdAt: true },
  })
  if (!message) return false
  await readUpTo(person.id, message.conversationId, message.createdAt)
  return true
}

/**
 * M 24: what the person's page is told of when it changes: the channels in their list, the one
 * their page has open (`open`, its group's id), if they may open it, and their own DMs, all
 * of which `personTopic` stands for. Null for whoever has no messaging (rule 55).
 */
export async function listWatched(person: Person, open: string | null): Promise<string[] | null> {
  if (!hasMessaging(person)) return null
  const groups = await prisma.group.findMany({
    where: open ? { OR: [listed(person), { id: open, ...opens(person) }] } : listed(person),
    select: { id: true },
  })
  return [personTopic(person.id), ...groups.map(({ id }) => id)]
}

/**
 * M 7 and 34: notes where messaging's switch stands, at the hub's start (instrumentation.ts),
 * which every change of its variables is: where it moved since the last start, whoever it now
 * gives messaging that it gave none then counts from this moment (`users.messaging_from`), and
 * what was written before counts as read for them. The first start that notes it has nothing
 * to compare with, and notes only where it stands. No signed-in person runs it.
 */
export async function noteSwitch(now = new Date()): Promise<void> {
  const position = env.messaging
  const named = [...env.messagingFor].sort()
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('messaging_switch'))`
    const before = await tx.messagingSwitch.findUnique({ where: { id: 1 } })
    if (before?.position === position && before.named.join() === named.join()) return
    if (before) {
      await tx.user.updateMany({
        where: {
          AND: [
            withMessaging(position, named),
            { NOT: withMessaging(before.position, before.named) },
          ],
        },
        data: { messagingFrom: now },
      })
    }
    const at = { position, named, at: now }
    await tx.messagingSwitch.upsert({ where: { id: 1 }, create: at, update: at })
  })
}
