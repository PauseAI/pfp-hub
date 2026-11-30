import { Prisma, type FeedbackKind, type GroupKind } from '@/generated/prisma/client'
import { dayOfDate } from '@/lib/days'
import { EMOJI } from '@/lib/emoji'
import { env } from '@/lib/env'
import { firstNameOf } from '@/lib/format'
import { isTeam, PROJECTS, TEAMS } from '@/lib/kinds'
import { personTopic, signal } from '@/lib/live'
import { mentionsIn, mentionText, saysChannel, type Mentionable } from '@/lib/messages'
import { placeOf } from '@/lib/zip'
import { taskOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { hasMessaging, inHub, managedBy, visibleTo, withMessaging } from './rules'

// Messaging (the vault's project ",implement messaging in the hub", whose Spec is "M N" here;
// rules 55 to 60 of data/rules.ts): the channels of teams and projects, the direct messages
// (DMs) between two people, what is written in them, and how far each person has read each.
// Every function asks first whether the person has messaging (rule 55: in the hub, and its
// switch), a channel only by its group, as the person stands to it at that moment (rule 56),
// and a DM by its two people alone (rule 57): nothing is kept of who is in a channel, so that
// leaving, being removed, a hidden group and a project's end hold at the next read and the
// next write.
//
// A message of a channel may answer another, the first of its thread (`threadId`; a DM has
// none), and may then be sent to the channel too (`alsoInChannel`), where it stands as well; a
// thread's first message may begin a task's discussion (`taskId`, one per task: M 8). The hub
// writes lines of its own (`line`, M 11), which nobody wrote: that somebody joined, which the
// database writes itself (the trigger `joined` of the migration `threads_and_lines`), and that
// a task was done (`noteDone`). What stands in a channel are its threads' first messages, the
// replies also sent there, and the lines; a thread's pane is its first message and its replies.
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
// (M 4.2), nor does one of a project that has ended (M 4.5). Of a channel, what stands in it
// counts; of a thread, its replies, from its own read mark on (`thread_reads`), where the
// thread counts for the reader: in a channel of their list, and in one they only manage where
// they wrote in it (M 4.2). The line that somebody joined counts for nobody (M 2.6), the other
// lines for everyone but whom they name, as a message does but for its author.
//
// The threads somebody follows, which stand under Threads and in the tab's count (the
// prototype's Spec 9 and its Uncertain choices 2 and 34), are those they wrote in, its first
// message or a reply, or were mentioned in, that have a reply, in a channel they open and that
// runs; `@channel` adds none.
//
// What is done to a message (rules 58 to 60): a message of a channel mentions some of the
// channel's people (M 9, `mentions`), and says `@channel` to all of them where whoever manages
// its group wrote it (M 4.3), both fixed when it is sent; people react to it with an emoji
// (`reactions`); its author edits it where they write, and deletes it, as whoever manages the
// channel's group deletes any message there (M 4.3, 4.5); a message that somebody answered in
// its thread leaves "Message deleted" in its place (M 2.5). A DM's message may carry a card, what
// the DM was begun from (M 10): a team or project the sender asks about, or the feedback an admin
// answers its writer about.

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

/**
 * A message as a list shows it, in a row or on a thread's card: who wrote it, "You" for the
 * reader and else by first name, none of the hub's line, whose words are its text, and what it
 * says (the prototype's `preview`).
 */
export type Preview = { by: string | null; text: string; at: Date }

/** A conversation in the person's list, as the list shows it (the prototype's Spec 9). */
export type Row = {
  /** What its address names (lib/links.ts): a channel's group, a DM's other person. */
  id: string
  kind: 'team' | 'project' | 'dm'
  /** The group's name, or the other person's. */
  name: string
  /** Its newest message that stands in it. */
  last: Preview | null
  /** How many messages in it count as unread for the reader (M 7, 12). */
  unread: number
}

/**
 * A thread the person follows, as Threads shows it (the prototype's Spec 9 and its Uncertain
 * choice 26): its channel, what it is about (its task, or its first message), its newest reply,
 * and how many of its replies the reader has not read.
 */
export type ThreadCard = {
  /** Its first message's id, which its address names beside its channel's (lib/links.ts). */
  id: string
  /** Its channel's group. */
  groupId: string
  channel: string
  /** Its task's title, or its first message as a list shows it. */
  title: string
  last: Preview
  replies: number
  unread: number
}

/**
 * The person's list (M 4.1, 5; the prototype's Spec 9 and its Uncertain choice 10): the
 * channels of their teams and of their projects, by name, and their DMs that have a message,
 * the newest first; and the threads they follow, unread first, then the newest (`threads`),
 * which stand under Threads at the top.
 */
export type ConversationList = { teams: Row[]; projects: Row[]; dms: Row[]; threads: ThreadCard[] }

/**
 * Who wrote a message, or whom the hub's line names. `inHub`: their profile opens (rule 6);
 * `messaging`: a DM with them is offered (rule 57).
 */
type Who = { id: string; name: string; inHub: boolean; messaging: boolean }

/**
 * A reaction as a message shows it (the prototype's Spec 10): the emoji, how many put it there,
 * whether the reader did, and who, by name, in the order they reacted.
 */
export type ShownReaction = { emoji: string; count: number; mine: boolean; who: string[] }

/**
 * A DM's card (M 10; the prototype's Spec 14 and 18, its Uncertain choice 13): the team or
 * project its sender asks about, with its page's address where it opens for the reader (`opens`),
 * or the feedback an admin answers, with its kind, when it was sent and what it says.
 */
export type Card =
  | {
      kind: 'group'
      group: { name: string; kind: GroupKind; slug: string; template: boolean }
      opens: boolean
    }
  | { kind: 'feedback'; feedback: FeedbackKind | null; at: Date; text: string }

/**
 * What a DM's box carries for its card (M 10), from its address: the id of a team or project
 * (`group`), or of a piece of feedback (`feedback`).
 */
export type About = { group?: string | null; feedback?: string | null }

/** A message as a page shows it. */
export type ShownMessage = {
  id: string
  /** What it says; nothing, of the hub's line and of a message whose author has gone. */
  text: string
  at: Date
  /**
   * Who wrote it; not of whoever was taken out since (M 4.4). None: the hub's line (`line`),
   * or a message whose author deleted their account after somebody answered it in its thread,
   * which stands as "Message deleted" (M 2.5, 6).
   */
  author: Who | null
  /**
   * The hub's own line (M 11): that `about` joined, from their town while they are in the hub
   * (rule 6), or marked a task done (`task`).
   */
  line: { kind: 'joined' | 'done'; about: Who & { town: string | null } } | null
  /**
   * Of a thread's first message, the task whose discussion its thread is (M 8); of the line
   * that a task was done, that task, by its title as it was then. `number`: where its page is
   * among its project's (lib/links.ts, `stepPath`); none once it is removed.
   */
  task: { title: string; number: number | null } | null
  /**
   * In a channel, of a reply that was also sent there: the thread it answers, by its first
   * message's id, and its task's title or that message's text (the prototype's Uncertain
   * choice 29).
   */
  repliedTo: { id: string; title: string } | null
  /** In a thread's pane, of a reply: it was also sent to the channel. */
  alsoInChannel: boolean
  /** In a channel, of a thread's first message: its replies; none while it has none. */
  replies: Replies | null
  /** Its author changed its text since it was sent: "(edited)". */
  edited: boolean
  /** The names of whom it mentions (M 9), which its text shows as mentions (lib/messages.ts, `partsOf`). */
  mentions: string[]
  /** It says `@channel` to everyone in it, from whoever manages its group (M 4.3). */
  atChannel: boolean
  /** Its reactions, in the order they were first put there. */
  reactions: ShownReaction[]
  /** Of a DM's message, its card (M 10). */
  card: Card | null
}

/**
 * A thread's replies as its first message shows them in the channel (the prototype's Spec 7):
 * how many, the circles of up to three who answered, the latest first, who answered last, by
 * first name, and how many the reader has not read, of a thread they follow.
 */
export type Replies = { count: number; who: string[]; last: string; unread: number }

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
    /**
     * Whom the reader may mention there (M 9): the channel's people (M 4.1) who have messaging,
     * but the reader, by name; what the box offers after an @, each with what it puts into the
     * text (`written`: their first name, or their full name where somebody else in the channel,
     * the reader too, has that first name).
     */
    mentionable: (Mentionable & { written: string })[]
    /**
     * The reader manages its group (rules 29, 39): they delete any message in it and write
     * `@channel` (M 4.3).
     */
    manages: boolean
    /** Its project has ended: nobody sends, edits or reacts (M 4.5). */
    ended: boolean
    /**
     * Of a collab, its tasks, in their order, which its box links a message to (M 8; the
     * prototype's Uncertain choice 30): done ones too.
     */
    tasks: ChannelTask[]
  }

/** A project's task, as the box's "Link to a task" lists it. */
export type ChannelTask = {
  id: string
  title: string
  /** Whose it is, by name; none: open. */
  who: string | null
  done: boolean
  /** The day it is due (lib/days.ts), if any. */
  due: string | null
}

/**
 * A thread as its pane shows it (M 12, 13; the prototype's Spec 7): its first message, and its
 * replies in the order written, the newest `FROM_AT_MOST` of them, with up to when it counts as
 * read for the reader, as the New line's place; none where it counts nothing for them (M 4.2:
 * of a channel they only manage, in which they did not write in it; 4.5).
 */
export type ThreadPage = {
  first: ShownMessage
  replies: ShownMessage[]
  readUpTo: Date | null
}

export type DmPage = Shown & {
  /** The other person: their town shows on a DM without a message, and their profile opens while they are in the hub (rule 6). */
  other: { id: string; name: string; town: string | null; inHub: boolean }
  /** Whether the person may write here: the other has messaging (rule 57). */
  writes: boolean
  /**
   * The card that the reader's next message carries (M 10), from what the page's address names
   * (`About`), as `about` names it to the box: where it may carry it, and has not yet.
   */
  offered: { card: Card; about: About } | null
}

/**
 * How many of a conversation's messages a page shows: its newest (M 13), among which its
 * first unread one, unless more came since; and how many more "Show earlier messages" shows.
 */
export const NEWEST = 100
/** What a page shows at most from a message on: of a long way back, the newest so many. */
const FROM_AT_MOST = 1000

/** Who a message is by, or whom a line names, as it is read with. */
const WHO = {
  select: { id: true, name: true, standing: true, isAdmin: true, email: true },
} as const

/** What a message is read with. */
const SHOWN = {
  id: true,
  text: true,
  createdAt: true,
  authorId: true,
  line: true,
  taskId: true,
  threadId: true,
  alsoInChannel: true,
  editedAt: true,
  atChannel: true,
  author: WHO,
  person: {
    select: {
      id: true,
      name: true,
      standing: true,
      isAdmin: true,
      email: true,
      zip: true,
      state: true,
    },
  },
  task: { select: { title: true } },
  thread: { select: { id: true, text: true, task: { select: { title: true } } } },
  mentions: { select: { user: { select: { name: true } } } },
  reactions: {
    orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    select: { emoji: true, userId: true, user: { select: { name: true } } },
  },
  aboutGroup: { select: { id: true, name: true, kind: true, slug: true, template: true } },
  aboutFeedback: { select: { kind: true, createdAt: true, text: true } },
} satisfies Prisma.MessageSelect

type Selected = Prisma.MessageGetPayload<{ select: typeof SHOWN }>

/** What stands in a channel (M 11; the prototype's Spec 7): a thread's first message, a reply also sent there, a line. */
const IN_CHANNEL = {
  OR: [{ threadId: null }, { alsoInChannel: true }],
} satisfies Prisma.MessageWhereInput

/** The order of a conversation: the newest first, as its messages are read from the end. */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.MessageOrderByWithRelationInput[]

/** Of a channel's project, where each task's page is: its number among them, by its id. */
type Numbers = Map<string, number>

/** Whom a message or a line names, as a page shows them. */
const whoOf = (one: Pick<Person, 'id' | 'name' | 'standing' | 'isAdmin' | 'email'>): Who => ({
  id: one.id,
  name: one.name,
  inHub: inHub(one),
  messaging: hasMessaging(one),
})

/** A message's reactions, one for each emoji, in the order it was first put there. */
function reactionsOf(reactions: Selected['reactions'], me: string): ShownReaction[] {
  const shown = new Map<string, ShownReaction>()
  for (const { emoji, userId, user } of reactions) {
    const one = shown.get(emoji) ?? { emoji, count: 0, mine: false, who: [] }
    one.count += 1
    one.mine ||= userId === me
    one.who.push(user.name)
    shown.set(emoji, one)
  }
  return [...shown.values()]
}

/**
 * A message as the database has it, as a page shows it to the reader `me`; `numbers`: of its
 * project's tasks; `opens`: the ids of the groups whose page opens for the reader, of what the
 * cards of a DM ask about.
 */
function shownMessage(
  message: Selected,
  me: string,
  numbers: Numbers,
  opens: Set<string> = new Set(),
): ShownMessage {
  const { author, person, task, thread, line, aboutGroup, aboutFeedback } = message
  const about = person && {
    ...whoOf(person),
    town: inHub(person) ? placeOf(person) : null,
  }
  return {
    id: message.id,
    text: message.text,
    at: message.createdAt,
    author: author && whoOf(author),
    line: line && about ? { kind: line, about } : null,
    task:
      line === 'done'
        ? { title: message.text, number: (message.taskId && numbers.get(message.taskId)) || null }
        : task && message.taskId
          ? { title: task.title, number: numbers.get(message.taskId) ?? null }
          : null,
    repliedTo:
      thread && message.alsoInChannel
        ? { id: thread.id, title: thread.task?.title ?? (thread.text || 'Message deleted') }
        : null,
    alsoInChannel: message.alsoInChannel,
    replies: null,
    edited: message.editedAt !== null,
    mentions: message.mentions.map(({ user }) => user.name),
    atChannel: message.atChannel,
    reactions: reactionsOf(message.reactions, me),
    card: aboutGroup
      ? { kind: 'group', group: aboutGroup, opens: opens.has(aboutGroup.id) }
      : aboutFeedback
        ? {
            kind: 'feedback',
            feedback: aboutFeedback.kind,
            at: aboutFeedback.createdAt,
            text: aboutFeedback.text,
          }
        : null,
  }
}

/**
 * M 13: the messages that a page shows of a conversation, of a channel what stands in it
 * (`IN_CHANNEL`), its newest `NEWEST`, or from the message with the id `from` on, and where
 * "Show earlier messages" would show from.
 */
async function shownOf(
  person: Person,
  conversationId: string | null,
  from: string | null,
  numbers: Numbers = new Map(),
): Promise<Pick<Shown, 'messages' | 'earlier'>> {
  if (!conversationId) return { messages: [], earlier: null }
  const here = { conversationId, ...IN_CHANNEL } satisfies Prisma.MessageWhereInput
  const start = from
    ? await prisma.message.findFirst({ where: { id: from, ...here }, select: { createdAt: true } })
    : null
  const newest = await prisma.message.findMany({
    where: { ...here, ...(start && { createdAt: { gte: start.createdAt } }) },
    orderBy: NEWEST_FIRST,
    take: start ? FROM_AT_MOST : NEWEST,
    select: SHOWN,
  })
  const opens = await opening(
    person,
    newest.flatMap(({ aboutGroup }) => (aboutGroup ? [aboutGroup.id] : [])),
  )
  const first = newest.at(-1)
  const before = first
    ? await prisma.message.findMany({
        where: {
          AND: [
            here,
            {
              OR: [
                { createdAt: { lt: first.createdAt } },
                { createdAt: first.createdAt, id: { lt: first.id } },
              ],
            },
          ],
        },
        orderBy: NEWEST_FIRST,
        take: NEWEST,
        select: { id: true },
      })
    : []
  return {
    messages: newest.reverse().map((message) => shownMessage(message, person.id, numbers, opens)),
    earlier: before.at(-1)?.id ?? null,
  }
}

/** Of these groups, those whose page opens for the person (rule 14): what a card links to. */
async function opening(person: Person, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  const groups = await prisma.group.findMany({
    where: { AND: [{ id: { in: ids } }, visibleTo(person)] },
    select: { id: true },
  })
  return new Set(groups.map(({ id }) => id))
}

/** Whether a reply counts as unread for the person, written after what they read (M 2.6, 12). */
const countsFor = (
  person: Person,
  message: { authorId: string | null; line: string | null; personId: string | null },
) =>
  message.authorId
    ? message.authorId !== person.id
    : message.line !== null && message.line !== 'joined' && message.personId !== person.id

/**
 * M 7: from when what is in the channels of these groups counts for the person, by group: the
 * latest of since when they are a member, when it or its team was last shown again, and what
 * `countsFrom` says.
 */
async function countsFromIn(person: Person, groupIds: string[]): Promise<Map<string, Date>> {
  if (groupIds.length === 0) return new Map()
  const rows = await prisma.$queryRaw<{ id: string; from: Date }[]>`
    SELECT g.id,
      coalesce(greatest(m.member_since, g.shown_at, t.shown_at, ${countsFrom(person)}::timestamptz), 'epoch') AS "from"
    FROM groups g
    LEFT JOIN groups t ON t.id = g.team_id
    LEFT JOIN memberships m ON m.group_id = g.id AND m.user_id = ${person.id} AND m.status = 'member'
    WHERE g.id = ANY(${groupIds}::text[])`
  return new Map(rows.map(({ id, from }) => [id, from]))
}

/** A thread's replies, as `repliesOf` reads them: the newest first. */
type Reply = {
  threadId: string | null
  authorId: string | null
  line: string | null
  personId: string | null
  createdAt: Date
  author: { name: string } | null
}

/** How many of a thread's replies count as unread for the person, after `read` (M 12). */
const unreadOf = (person: Person, replies: Reply[], read: Date) =>
  replies.filter((reply) => reply.createdAt > read && countsFor(person, reply)).length

/** Who wrote a reply, as its thread's first message names them: by first name; the hub's line, "PFP". */
const firstName = (reply: Reply) => (reply.author ? firstNameOf(reply.author.name) : 'PFP')

/**
 * The person's threads (the module's head), of those whose first message is one of `roots` where
 * that is given, with their replies, the newest first, and up to when each counts as read for
 * them (M 7, 12): a thread is theirs where they wrote in it or were mentioned in it (not by
 * `@channel`: the prototype's Uncertain choice 34), it has a reply, and its channel is one they
 * open and that runs.
 */
async function followedOf(person: Person, roots?: string[]) {
  const mentioned = { mentions: { some: { userId: person.id } } } satisfies Prisma.MessageWhereInput
  const wrote = await prisma.message.findMany({
    where: {
      threadId: null,
      ...(roots && { id: { in: roots } }),
      conversation: { groupId: { not: null } },
      replies: { some: {} },
      OR: [
        { authorId: person.id },
        mentioned,
        { replies: { some: { OR: [{ authorId: person.id }, mentioned] } } },
      ],
    },
    select: {
      ...SHOWN,
      conversation: { select: { groupId: true, group: { select: { name: true } } } },
      replies: {
        orderBy: NEWEST_FIRST,
        select: {
          threadId: true,
          authorId: true,
          line: true,
          personId: true,
          createdAt: true,
          text: true,
          author: { select: { name: true } },
          person: { select: { name: true } },
        },
      },
      threadReads: { where: { userId: person.id }, select: { upTo: true } },
    },
  })
  const groupIds = [...new Set(wrote.map(({ conversation }) => conversation.groupId!))]
  const open = new Set(
    (
      await prisma.group.findMany({
        where: { id: { in: groupIds }, AND: [opens(person), { ended: null }] },
        select: { id: true },
      })
    ).map(({ id }) => id),
  )
  const from = await countsFromIn(person, [...open])
  return wrote
    .filter(({ conversation }) => open.has(conversation.groupId!))
    .map((thread) => {
      const groupId = thread.conversation.groupId!
      const counted = from.get(groupId) ?? new Date(0)
      const mark = thread.threadReads[0]?.upTo
      const read = mark && mark > counted ? mark : counted
      return { thread, groupId, read, unread: unreadOf(person, thread.replies, read) }
    })
}

/** A message, or a reply, as a list shows it (the prototype's `preview`). */
function previewOf(
  person: Person,
  message: {
    authorId: string | null
    author: { name: string } | null
    line: string | null
    person: { name: string } | null
    text: string
    createdAt: Date
  },
): Preview {
  const { author, line, text, createdAt: at } = message
  if (line) {
    const name = message.person?.name ?? ''
    return {
      by: null,
      text: line === 'joined' ? `${name} joined` : `${name} marked ${text} done`,
      at,
    }
  }
  if (!author) return { by: null, text: 'Message deleted', at }
  const by = message.authorId === person.id ? 'You' : firstNameOf(author.name)
  return { by, text: text.replace(/\s+/g, ' '), at }
}

/** A preview as one line of text: "Laura: Thursday.", "Priya Raman joined". */
const lineOf = ({ by, text }: Preview) => (by ? `${by}: ${text}` : text)

/**
 * The person's threads as Threads shows them (the prototype's Spec 9, its Uncertain choice
 * 26): unread first, then by their newest reply, the newest first.
 */
async function threadsOf(person: Person): Promise<ThreadCard[]> {
  const threads = await followedOf(person)
  return threads
    .map(({ thread, groupId, unread }) => {
      const newest = thread.replies[0]
      return {
        id: thread.id,
        groupId,
        channel: thread.conversation.group?.name ?? '',
        title: thread.task?.title ?? lineOf(previewOf(person, thread)),
        last: previewOf(person, newest),
        replies: thread.replies.length,
        unread,
      }
    })
    .sort(
      (a, b) =>
        Number(b.unread > 0) - Number(a.unread > 0) || b.last.at.getTime() - a.last.at.getTime(),
    )
}

/**
 * Of a channel's messages that a page shows, the replies of each thread's first message (the
 * prototype's Spec 7): how many, who, and how many the reader has not read, of a thread they
 * follow.
 */
async function withReplies(person: Person, messages: ShownMessage[]): Promise<ShownMessage[]> {
  const roots = messages.filter((message) => !message.line && !message.repliedTo)
  if (roots.length === 0) return messages
  const ids = roots.map(({ id }) => id)
  const [replies, followed] = await Promise.all([
    prisma.message.findMany({
      where: { threadId: { in: ids } },
      orderBy: NEWEST_FIRST,
      select: {
        threadId: true,
        authorId: true,
        line: true,
        personId: true,
        createdAt: true,
        author: { select: { name: true } },
      },
    }),
    followedOf(person, ids),
  ])
  const unread = new Map(followed.map(({ thread, unread }) => [thread.id, unread]))
  return messages.map((message) => {
    const own = replies.filter(({ threadId }) => threadId === message.id)
    if (own.length === 0) return message
    const who = [...new Set(own.flatMap(({ author }) => (author ? [author.name] : [])))]
    return {
      ...message,
      replies: {
        count: own.length,
        who: who.slice(0, 3),
        last: firstName(own[0]),
        unread: unread.get(message.id) ?? 0,
      },
    }
  })
}

/** Of a collab, its tasks in their order, and where each one's page is among them. */
async function tasksOf(groupId: string, kind: GroupKind) {
  const tasks =
    kind === 'collab'
      ? await prisma.task.findMany({
          where: { groupId },
          orderBy: taskOrder,
          select: {
            id: true,
            title: true,
            done: true,
            due: true,
            assignee: { select: { name: true } },
          },
        })
      : []
  const listed: ChannelTask[] = tasks.map(({ id, title, done, due, assignee }) => ({
    id,
    title,
    who: assignee?.name ?? null,
    done,
    due: dayOfDate(due),
  }))
  return { tasks: listed, numbers: new Map(tasks.map(({ id }, index) => [id, index + 1])) }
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
  line: string | null
  personName: string | null
}

/**
 * M 7 and 12, for the conversations that `which` picks of those in the person's list (a channel
 * that stands in it, or a DM of theirs: the caller holds that): up to when each counts as read
 * for them, how many of the messages that stand in it count as unread for them (`countsFor`),
 * and its newest one. The moment from which a conversation counts is the latest of what
 * `countsFrom` and the module's head say; how far they read it, their read mark.
 */
function standingsOf(person: Person, which: Prisma.Sql): Promise<Standing[]> {
  const me = person.id
  // Where none of them is known, all of it counts: from the beginning.
  const read = Prisma.sql`coalesce(greatest(r.up_to, m.member_since, g.shown_at, t.shown_at, ${countsFrom(person)}::timestamptz), 'epoch')`
  const stands = Prisma.sql`(x.thread_id IS NULL OR x.also_in_channel)`
  return prisma.$queryRaw<Standing[]>`
    SELECT c.id, c.group_id AS "groupId",
      CASE WHEN c.group_id IS NULL THEN
        CASE WHEN c.first_id = ${me} THEN c.second_id ELSE c.first_id END
      END AS "otherId",
      ${read} AS "readUpTo",
      (SELECT count(*)::int FROM messages x
        WHERE x.conversation_id = c.id AND ${stands} AND x.created_at > ${read}
          AND (x.author_id <> ${me}
            OR (x.author_id IS NULL AND x.line <> 'joined' AND x.person_id <> ${me}))) AS unread,
      newest.text, newest.created_at AS at, newest.author_id AS "authorId", newest.name AS "authorName",
      newest.line::text, newest.person_name AS "personName"
    FROM conversations c
    LEFT JOIN groups g ON g.id = c.group_id
    LEFT JOIN groups t ON t.id = g.team_id
    LEFT JOIN memberships m ON m.group_id = c.group_id AND m.user_id = ${me} AND m.status = 'member'
    LEFT JOIN read_marks r ON r.conversation_id = c.id AND r.user_id = ${me}
    LEFT JOIN LATERAL (
      SELECT x.text, x.created_at, x.author_id, u.name, x.line, p.name AS person_name FROM messages x
      LEFT JOIN users u ON u.id = x.author_id
      LEFT JOIN users p ON p.id = x.person_id
      WHERE x.conversation_id = c.id AND ${stands}
      ORDER BY x.created_at DESC, x.id DESC LIMIT 1
    ) newest ON true
    WHERE ${which}`
}

/** A conversation's newest message, as a list shows it. */
function lastOf(person: Person, standing: Standing | undefined): Row['last'] {
  if (!standing?.at || standing.text === null) return null
  return previewOf(person, {
    authorId: standing.authorId,
    author: standing.authorName === null ? null : { name: standing.authorName },
    line: standing.line,
    person: standing.personName === null ? null : { name: standing.personName },
    text: standing.text,
    createdAt: standing.at,
  })
}

/**
 * Rules 56 and 57: the person's list (M 4.1, 5; the prototype's Spec 9): the channels of the
 * teams and projects they are a member of or lead, by name, and their DMs that have a
 * message, the newest first; each with its newest message and how much of it is unread; and
 * the threads they follow (the module's head). Null for whoever has no messaging (rule 55).
 */
export async function listConversations(person: Person): Promise<ConversationList | null> {
  if (!hasMessaging(person)) return null
  const list: ConversationList = { teams: [], projects: [], dms: [], threads: [] }
  list.threads = await threadsOf(person)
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
  const { tasks, numbers } = await tasksOf(group.id, group.kind)
  const [people, shown, standings, manages] = await Promise.all([
    peopleOf(group.id),
    shownOf(person, conversationId, from, numbers),
    inList ? standingsOf(person, Prisma.sql`c.id = ${conversationId}`) : [],
    managesGroup(person, group.id),
  ])
  return {
    id: group.id,
    name: group.name,
    team: isTeam(group.kind),
    kind: group.kind,
    slug: group.slug,
    people: people.length,
    mentionable: people
      .filter((one) => one.id !== person.id)
      .map((one) => ({ ...one, written: mentionText(one, people) })),
    manages,
    ended: group.ended !== null,
    tasks,
    ...shown,
    messages: await withReplies(person, shown.messages),
    readUpTo: standings[0]?.readUpTo ?? null,
  }
}

/**
 * M 4.1: who is in the channel of the group with this id: of its members and its lead, whoever
 * has messaging (rule 55), by name. They read it, an @ offers them (M 9), `@channel` reaches them.
 */
function peopleOf(groupId: string): Promise<Mentionable[]> {
  return prisma.user.findMany({
    where: {
      AND: [
        withMessaging(),
        {
          OR: [
            { memberships: { some: { groupId, status: 'member' } } },
            { ledGroups: { some: { id: groupId } } },
          ],
        },
      ],
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true },
  })
}

/** Rules 29 and 39: whether the person manages the group with this id (M 4.3). */
async function managesGroup(person: Person, groupId: string): Promise<boolean> {
  // An admin's `managedBy` is the empty filter, which Prisma would pass among others (fact 64).
  if (person.isAdmin) return inHub(person)
  return (await prisma.group.count({ where: { AND: [{ id: groupId }, managedBy(person)] } })) > 0
}

/**
 * Rule 56: of the channel of the group with this id, the thread whose first message has the id
 * `first` (the prototype's Spec 7): that message and its replies, and up to when it counts as
 * read for the person (M 12; the module's head). Null for whoever may not open the channel, has
 * no messaging (rule 55), and for a message that begins no thread there: a reply, or the hub's
 * line, which takes none (the prototype's Uncertain choice 29).
 */
export async function getThread(
  person: Person,
  id: string,
  first: string,
): Promise<ThreadPage | null> {
  if (!hasMessaging(person)) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, kind: true, ended: true },
  })
  if (!group) return null
  const root = await prisma.message.findFirst({
    where: { id: first, threadId: null, line: null, conversation: { groupId: group.id } },
    select: SHOWN,
  })
  if (!root) return null
  const [{ numbers }, replies, inList, followed, from, mark] = await Promise.all([
    tasksOf(group.id, group.kind),
    prisma.message.findMany({
      where: { threadId: root.id },
      orderBy: NEWEST_FIRST,
      take: FROM_AT_MOST,
      select: SHOWN,
    }),
    prisma.group.count({ where: { AND: [{ id }, listed(person)] } }),
    followedOf(person, [root.id]),
    countsFromIn(person, [group.id]),
    prisma.threadRead.findUnique({
      where: { userId_threadId: { userId: person.id, threadId: root.id } },
      select: { upTo: true },
    }),
  ])
  const counts = group.ended === null && (inList > 0 || followed.length > 0)
  const counted = from.get(group.id) ?? new Date(0)
  return {
    first: shownMessage(root, person.id, numbers),
    replies: replies.reverse().map((reply) => ({
      ...shownMessage(reply, person.id, numbers),
      // In its thread's pane a reply names no thread: it stands in it.
      repliedTo: null,
    })),
    readUpTo: counts ? (mark && mark.upTo > counted ? mark.upTo : counted) : null,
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
 * the other has it too. Null for anybody else, and for oneself. `about`: what the page's address
 * names for a card (M 10), which the reader's next message carries where `cardOf` allows it.
 */
export async function getDm(
  person: Person,
  otherId: string,
  from: string | null = null,
  about: About = {},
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
  const [shown, standings, card] = await Promise.all([
    shownOf(person, conversation?.id ?? null, from),
    conversation ? standingsOf(person, Prisma.sql`c.id = ${conversation.id}`) : [],
    writes ? cardOf(person, other.id, conversation?.id ?? null, about) : null,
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
    offered: card && { card: card.shown, about: card.about },
  }
}

/**
 * Rule 60 (M 10): the card that the person's next message in their DM with `otherId` carries,
 * from what the DM's address names: a team or project whose page shows to the person (rule 14:
 * "Ask a question"), or a piece of feedback of `otherId`'s where the person is an admin ("Reply
 * in a DM"). Only the first message sent after it carries it (the prototype's Uncertain choice
 * 13): none where they sent one with it there already. What the message stores (`stored`), what
 * a page shows of it (`shown`), and what names it to the box (`about`).
 */
async function cardOf(
  person: Person,
  otherId: string,
  conversationId: string | null,
  about: About,
): Promise<{
  stored: { aboutGroupId: string } | { aboutFeedbackId: string }
  shown: Card
  about: About
} | null> {
  const sent = (where: Prisma.MessageWhereInput) =>
    conversationId
      ? prisma.message.count({ where: { conversationId, authorId: person.id, ...where } })
      : Promise.resolve(0)
  if (about.group) {
    const group = await prisma.group.findFirst({
      where: {
        AND: [{ id: about.group, kind: { in: [...PROJECTS, ...TEAMS] } }, visibleTo(person)],
      },
      select: { id: true, name: true, kind: true, slug: true, template: true },
    })
    if (!group || (await sent({ aboutGroupId: group.id })) > 0) return null
    return {
      stored: { aboutGroupId: group.id },
      shown: { kind: 'group', group, opens: true },
      about: { group: group.id },
    }
  }
  if (about.feedback && person.isAdmin) {
    const feedback = await prisma.feedback.findFirst({
      where: { id: about.feedback, userId: otherId },
      select: { id: true, kind: true, createdAt: true, text: true },
    })
    if (!feedback || (await sent({ aboutFeedbackId: feedback.id })) > 0) return null
    return {
      stored: { aboutFeedbackId: feedback.id },
      shown: {
        kind: 'feedback',
        feedback: feedback.kind,
        at: feedback.createdAt,
        text: feedback.text,
      },
      about: { feedback: feedback.id },
    }
  }
  return null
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
 * Where a message goes in its channel: in reply to a thread's first message (`threadId`), and
 * then also into the channel (`alsoInChannel`), or as the first message of a task's thread
 * (`taskId`). None of them: it stands in the conversation.
 */
type Placed = { threadId?: string; alsoInChannel?: boolean; taskId?: string }

/**
 * What a message carries besides its text, fixed as it is sent: whom it mentions (M 9) and its
 * `@channel` (M 4.3), of a channel; its card, of a DM (M 10).
 */
type Carried = {
  mentions?: string[]
  atChannel?: boolean
  aboutGroupId?: string
  aboutFeedbackId?: string
}

/** A thread's first message that is gone while a reply to it was being written. */
class Gone extends Error {}

/**
 * Holds a thread (its first message's id) for the rest of the transaction: a reply and the
 * deletion of its first message wait for each other, so that neither takes the other's away.
 */
async function lockThread(tx: Prisma.TransactionClient, first: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`thread ${first}`}))`
}

/**
 * Writes a message into the conversation with this id (or the one `make` makes, for a first
 * message), by the person, under the id `key` that its box made (M 14: a message that arrives
 * twice is stored once), as read by them up to it, since they see where they wrote it (M 12):
 * its thread, and the conversation where it stands there. `place` says where it goes in a
 * channel, from within the transaction that writes it; `carried`, what it carries besides.
 */
async function write(
  person: Person,
  conversation: () => Promise<{ id: string }>,
  text: string,
  key: string,
  place: (tx: Prisma.TransactionClient) => Promise<Placed> = async () => ({}),
  carried: Carried = {},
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
    await prisma.$transaction(async (tx) => {
      const { threadId, alsoInChannel = false, taskId } = await place(tx)
      const { mentions = [], ...card } = carried
      const message = await tx.message.create({
        data: {
          id: key,
          conversationId,
          authorId: person.id,
          text,
          threadId,
          alsoInChannel,
          taskId,
          ...card,
        },
        select: { createdAt: true },
      })
      if (mentions.length > 0) {
        await tx.mention.createMany({
          data: mentions.map((userId) => ({ messageId: key, userId })),
        })
      }
      if (threadId) await readThreadUpTo(tx, person.id, threadId, message.createdAt)
      if (!threadId || alsoInChannel) {
        await readUpTo(tx, person.id, conversationId, message.createdAt)
      }
    })
  } catch (error) {
    // The thread it answers was deleted meanwhile: there is nowhere to write it.
    if (error instanceof Gone) return null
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
 * Where in a channel a message goes (the prototype's Spec 7 and 8): `thread`, the first message
 * of the thread it answers, and `also`, that it goes into the channel too; or `task`, one of the
 * channel's project's tasks that it is linked to. `mentions`: the people that the box's
 * suggestions put into its text (M 9), by their ids.
 */
export type To = {
  thread?: string | null
  also?: boolean
  task?: string | null
  mentions?: string[]
}

/**
 * Rule 56: writes the person's message into the channel of the group with this id, and says so
 * to whoever has it on a page, and of a reply to whoever follows its thread. `text` is what the
 * box held, read by `readMessage`, and `key` the id its box made for it (lib/messages.ts; a new
 * one where none is given): no text is nothing to send. `to` (the prototype's Spec 7 and 8): a
 * reply in the thread of the channel's message `thread`, which takes replies (no line of the
 * hub's: its Uncertain choice 29), also sent to the channel where `also` says so; or, linked to
 * the project's `task`, the first message of the task's thread, or, where it has one, a reply
 * there that is also sent to the channel (one thread per task: M 8). A task that is gone leaves
 * a plain message. Whom it mentions is fixed here (rule 59; M 9): of the channel's people, but
 * the sender, those its text names by @ and a name only one of them has, and those of
 * `to.mentions` whose name it says; and `@channel` where the sender manages the group (M 4.3).
 * What came of it: `Sent`.
 */
export async function sendMessage(
  person: Person,
  id: string,
  text: string,
  key: string = crypto.randomUUID(),
  to: To = {},
): Promise<Sent> {
  if (!hasMessaging(person) || !text) return null
  const group = await prisma.group.findFirst({
    where: { id, ...opens(person) },
    select: { id: true, ended: true },
  })
  if (!group) return null
  if (group.ended) return 'ended'
  const inChannel = { conversation: { groupId: group.id } } satisfies Prisma.MessageWhereInput
  let place: Parameters<typeof write>[4]
  let thread: string | null = null
  if (to.thread) {
    const first = await prisma.message.findFirst({
      where: { id: to.thread, threadId: null, line: null, ...inChannel },
      select: { id: true },
    })
    if (!first) return null
    thread = first.id
    place = async (tx) => {
      // Its first message may have been deleted meanwhile, which waits for a reply that is
      // being written, as a reply waits for it (deleteMessage).
      await lockThread(tx, first.id)
      if (!(await tx.message.count({ where: { id: first.id } }))) throw new Gone()
      return { threadId: first.id, alsoInChannel: to.also === true }
    }
  } else if (to.task) {
    const task = await prisma.task.findFirst({
      where: { id: to.task, groupId: group.id },
      select: { id: true },
    })
    if (task) {
      // One thread per task, also of two first messages at one moment: the second waits for
      // the first, and answers it.
      place = async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`task thread ${task.id}`}))`
        const first = await tx.message.findFirst({
          where: { taskId: task.id, threadId: null, line: null, ...inChannel },
          select: { id: true },
        })
        thread = first?.id ?? null
        if (first) await lockThread(tx, first.id)
        if (first && !(await tx.message.count({ where: { id: first.id } }))) throw new Gone()
        return first ? { threadId: first.id, alsoInChannel: true } : { taskId: task.id }
      }
    }
  }
  const [people, manages] = await Promise.all([peopleOf(group.id), managesGroup(person, group.id)])
  const mentionable = people.filter(({ id }) => id !== person.id)
  const carried = {
    mentions: mentionsIn(text, mentionable, to.mentions ?? []),
    atChannel: manages && saysChannel(text),
  }
  const sent = await write(
    person,
    () => conversationOf({ groupId: group.id }),
    text,
    key,
    place,
    carried,
  )
  if (sent !== 'sent') return sent
  await tell({ groupId: group.id, firstId: null, secondId: null }, thread)
  return sent
}

/**
 * Says to whoever has the conversation on a page that something changed in it (lib/live.ts,
 * M 24): a channel by its group, a DM to both of its people; and of a thread (`thread`, its first
 * message), to whoever follows it, also in a channel they only manage, which their pages listen
 * to by their own topic alone (listWatched).
 */
async function tell(
  conversation: { groupId: string | null; firstId: string | null; secondId: string | null },
  thread: string | null,
): Promise<void> {
  if (conversation.groupId) signal(conversation.groupId)
  for (const id of [conversation.firstId, conversation.secondId]) if (id) signal(personTopic(id))
  if (!thread) return
  const writers = await prisma.message.findMany({
    where: { OR: [{ id: thread }, { threadId: thread }], authorId: { not: null } },
    distinct: ['authorId'],
    select: { authorId: true },
  })
  for (const { authorId } of writers) signal(personTopic(authorId!))
}

/**
 * M 11: the hub's line that the person marked the task with this id done, in its project's
 * channel, after they did (`setTaskDone` of data/projects.ts, `updateTask` of data/manage.ts),
 * and only where it went from open to done; it says so to whoever has the channel on a page.
 * None where the person has no messaging (rule 55, M 34), and none in a project that has ended.
 */
export async function noteDone(person: Person, taskId: string): Promise<void> {
  if (!hasMessaging(person)) return
  const task = await prisma.task.findFirst({
    where: { id: taskId, done: true, group: { ...WITH_CHANNEL, ended: null } },
    select: { id: true, title: true, groupId: true },
  })
  if (!task) return
  const { id: conversationId } = await conversationOf({ groupId: task.groupId })
  await prisma.message.create({
    data: { conversationId, text: task.title, line: 'done', personId: person.id, taskId: task.id },
  })
  signal(task.groupId)
}

/**
 * Rule 57: writes the person's message into their DM with the person whose id this is, which
 * its first message begins, and says so to both. As `sendMessage`; null where either has no
 * messaging. Beginning a DM counts against the person's limit of a day (M 14). `about`: what
 * the DM's address named for a card, which the message carries where `cardOf` allows it
 * (rule 60; M 10).
 */
export async function sendDm(
  person: Person,
  otherId: string,
  text: string,
  key: string = crypto.randomUUID(),
  about: About = {},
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
  const card = await cardOf(person, other.id, there?.id ?? null, about)
  const sent = await write(
    person,
    () => (there ? Promise.resolve(there) : conversationOf(pair)),
    text,
    key,
    undefined,
    card?.stored,
  )
  if (sent === 'sent') await tell({ groupId: null, ...pair }, null)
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

/** What a message is read with to act on it. */
const ACTED_ON = {
  id: true,
  authorId: true,
  threadId: true,
  text: true,
  conversation: {
    select: { groupId: true, firstId: true, secondId: true, group: { select: { ended: true } } },
  },
} satisfies Prisma.MessageSelect

/**
 * Rules 56 to 58: the message with this id, which somebody wrote, where the person reads it (a
 * channel they open, their own DM), with whether they write in its conversation (`writes`: a
 * channel whose project runs, a DM whose other person has messaging: M 4.5, rule 57) and
 * manage its channel's group (`manages`). Null for the hub's line, a message deleted, and
 * anything the person does not read.
 */
async function actedOn(person: Person, messageId: string) {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      line: null,
      authorId: { not: null },
      conversation: { OR: [{ group: opens(person) }, ...dmsOf(person).OR] },
    },
    select: ACTED_ON,
  })
  if (!message) return null
  const { groupId, firstId, secondId, group } = message.conversation
  if (groupId) {
    return { message, writes: group?.ended === null, manages: await managesGroup(person, groupId) }
  }
  const other = await prisma.user.findUnique({
    where: { id: firstId === person.id ? secondId! : firstId! },
    select: { id: true, standing: true, isAdmin: true, email: true },
  })
  return { message, writes: other !== null && writesTo(person, other), manages: false }
}

/**
 * What came of an edit: `edited` (also where the text was the same), `ended` in a project that
 * has ended (M 4.5), and null where the person may not edit it: not theirs, or a conversation
 * they no longer write in (rules 56 to 58).
 */
export type Edited = 'edited' | 'ended' | null

/**
 * Rule 58: the person's own message with this id now says `text` (read by `readMessage`; empty
 * is nothing), where they write (the prototype's Spec 10): marked "(edited)", and said to whoever
 * has it on a page. It mentions and emails nobody anew (M 9): whom it mentioned stays as it was
 * sent, and so does its `@channel`.
 */
export async function editMessage(
  person: Person,
  messageId: string,
  text: string,
): Promise<Edited> {
  if (!hasMessaging(person) || !text) return null
  const found = await actedOn(person, messageId)
  if (!found || found.message.authorId !== person.id) return null
  if (!found.writes) return found.message.conversation.groupId ? 'ended' : null
  if (found.message.text === text) return 'edited'
  await prisma.message.update({ where: { id: messageId }, data: { text, editedAt: new Date() } })
  await tell(found.message.conversation, found.message.threadId)
  return 'edited'
}

/**
 * Rule 58: deletes the message with this id, the person's own, or any in the channel of a group
 * they manage (M 4.3), also in a project that has ended (M 4.5), and says so to whoever has it on
 * a page. A thread's first message that has replies leaves "Message deleted" in its place, with
 * its replies (M 2.5): its text, its author, whom it mentioned and its reactions go, its task
 * stays. A message without replies goes whole, and so does such a "Message deleted" with its
 * last reply. What it said stays in history until its author's account is deleted (M 27).
 * False where nothing was deleted.
 */
export async function deleteMessage(person: Person, messageId: string): Promise<boolean> {
  if (!hasMessaging(person)) return false
  const found = await actedOn(person, messageId)
  if (!found || (found.message.authorId !== person.id && !found.manages)) return false
  const { threadId, conversation } = found.message
  await prisma.$transaction(async (tx) => {
    await lockThread(tx, threadId ?? messageId)
    const answered =
      threadId === null && (await tx.message.count({ where: { threadId: messageId } })) > 0
    if (answered) {
      await tx.mention.deleteMany({ where: { messageId } })
      await tx.reaction.deleteMany({ where: { messageId } })
      await tx.message.update({
        where: { id: messageId },
        data: { authorId: null, text: '', atChannel: false, editedAt: null },
      })
      return
    }
    await tx.message.deleteMany({ where: { id: messageId } })
    if (threadId) {
      await tx.message.deleteMany({
        where: { id: threadId, authorId: null, line: null, replies: { none: {} } },
      })
    }
  })
  await tell(conversation, threadId ?? messageId)
  return true
}

/** Every emoji a reaction may be (lib/emoji.ts). */
const REACTIONS = new Set(EMOJI.flatMap(([, emoji]) => emoji.map(([one]) => one)))

/**
 * Rule 58: the person's reaction `emoji` (one of lib/emoji.ts) on the message with this id is
 * there (`on`) or not, where they write (the prototype's Spec 10; M 4.5), and whoever has it on
 * a page is told. The same twice changes nothing the second time. False where the person may
 * not react there.
 */
export async function react(
  person: Person,
  messageId: string,
  emoji: string,
  on: boolean,
): Promise<boolean> {
  if (!hasMessaging(person) || !REACTIONS.has(emoji)) return false
  const found = await actedOn(person, messageId)
  if (!found?.writes) return false
  const theirs = { messageId, userId: person.id, emoji }
  if (on) {
    await prisma.reaction.createMany({ data: [theirs], skipDuplicates: true })
  } else {
    await prisma.reaction.deleteMany({ where: theirs })
  }
  await tell(found.message.conversation, found.message.threadId)
  return true
}

/** Notes that the person has read the conversation up to `upTo`, never back (M 12). */
async function readUpTo(
  db: Prisma.TransactionClient,
  userId: string,
  conversationId: string,
  upTo: Date,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO read_marks (user_id, conversation_id, up_to)
    VALUES (${userId}, ${conversationId}, ${upTo})
    ON CONFLICT (user_id, conversation_id)
    DO UPDATE SET up_to = greatest(read_marks.up_to, excluded.up_to)`
}

/** Notes that the person has read the thread of this first message up to `upTo`, never back (M 12). */
async function readThreadUpTo(
  db: Prisma.TransactionClient,
  userId: string,
  threadId: string,
  upTo: Date,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO thread_reads (user_id, thread_id, up_to)
    VALUES (${userId}, ${threadId}, ${upTo})
    ON CONFLICT (user_id, thread_id)
    DO UPDATE SET up_to = greatest(thread_reads.up_to, excluded.up_to)`
}

/**
 * M 12: the person has read the conversation of the message with this id up to it, or, where
 * `inThread` says so, its thread: their browser says so of the newest message that stood on
 * their screen in that pane while the page was in front (components/messages/conversation.tsx).
 * Only where it counts for them (rules 56 and 57; the module's head): a conversation in their
 * list, not a channel that they only manage nor one of a project that has ended; and a thread
 * of a channel in their list, or one they wrote in of a channel they only manage. False where
 * nothing was noted.
 */
export async function markRead(
  person: Person,
  messageId: string,
  inThread = false,
): Promise<boolean> {
  if (!hasMessaging(person)) return false
  if (inThread) {
    const message = await prisma.message.findFirst({
      where: {
        id: messageId,
        // A reply, or a thread's first message: no line of the hub's, which takes no replies.
        OR: [{ threadId: { not: null } }, { line: null }],
        conversation: { group: { AND: [opens(person), { ended: null }] } },
      },
      select: {
        id: true,
        threadId: true,
        createdAt: true,
        conversation: { select: { groupId: true } },
      },
    })
    const first = message && (message.threadId ?? message.id)
    if (!message || !first) return false
    const inList = await prisma.group.count({
      where: { AND: [{ id: message.conversation.groupId! }, listed(person)] },
    })
    if (inList === 0 && (await followedOf(person, [first])).length === 0) return false
    await readThreadUpTo(prisma, person.id, first, message.createdAt)
    return true
  }
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      conversation: { OR: [{ group: listed(person) }, ...dmsOf(person).OR] },
    },
    select: { conversationId: true, createdAt: true },
  })
  if (!message) return false
  await readUpTo(prisma, person.id, message.conversationId, message.createdAt)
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
