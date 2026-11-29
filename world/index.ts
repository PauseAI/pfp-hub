// The invented world (README, The world): the one place people, teams, projects and messages
// come from. One moment, Sunday 2026-11-29 in the evening: the Raleigh group plans its rally of
// Dec 13. A state is one of three people looking at the hub at that moment (`STATES`), and
// `viewOf` gives a page what that person sees.

/** The moment it is in the prototype. Times are written as they are read: local, no zone. */
export const NOW = '2026-11-29T19:30'

export const PEOPLE = {
  dana: { name: 'Dana Ruiz', town: 'Raleigh' },
  keisha: { name: 'Keisha Brown', town: 'Durham' },
  tom: { name: 'Tom Becker', town: 'Cary' },
  grace: { name: 'Grace Liu', town: 'Raleigh' },
  owen: { name: 'Owen Mercer', town: 'Raleigh' },
  priya: { name: 'Priya Natarajan', town: 'Cary' },
  luis: { name: 'Luis Ortega', town: 'Garner' },
  hannah: { name: 'Hannah Fields', town: 'Raleigh' },
  marcus: { name: 'Marcus Hale', town: 'Wake Forest' },
  ellie: { name: 'Ellie Sutton', town: 'Apex' },
  jamal: { name: 'Jamal Wright', town: 'Chapel Hill' },
  renee: { name: 'Renee Park', town: 'Brooklyn' },
  alex: { name: 'Alex Moreno', town: 'Philadelphia' },
  sofia: { name: 'Sofia Lind', town: 'Columbus' },
} as const satisfies Record<string, { name: string; town: string }>

export type PersonId = keyof typeof PEOPLE
export type Person = { id: PersonId; name: string; town: string }

export function person(id: PersonId): Person {
  return { id, ...PEOPLE[id] }
}

/** The admin who looks after volunteers: "Ask the PFP team" is a DM with her (Spec 18). */
export const PFP_TEAM: PersonId = 'renee'

/**
 * A team or a project: each has exactly one channel, named like it, whose members are its
 * members (Spec 5.1). `managers` may post announcements and delete any message (the lead is
 * one). `oneClick`: anyone joins with one click, so its channel takes announcements only
 * (Spec 12); `count` is how many are in it, of whom `members` are those the world names.
 */
export type Group = {
  slug: string
  kind: 'team' | 'project'
  name: string
  lead: PersonId | null
  managers: PersonId[]
  members: PersonId[]
  oneClick?: true
  count?: number
}

export const GROUPS: Group[] = [
  {
    slug: 'raleigh',
    kind: 'team',
    name: 'People for a Pause Raleigh',
    lead: 'grace',
    managers: ['grace'],
    members: ['grace', 'dana', 'keisha', 'owen', 'hannah', 'ellie', 'luis'],
  },
  {
    slug: 'raleigh-rally',
    kind: 'project',
    name: 'Raleigh rally, Dec 13',
    lead: 'keisha',
    managers: ['keisha'],
    members: ['keisha', 'dana', 'owen', 'priya', 'luis', 'hannah', 'marcus'],
  },
  {
    slug: 'call-your-senators',
    kind: 'project',
    name: 'Call your senators week',
    lead: 'alex',
    managers: ['alex', 'renee'],
    members: ['alex', 'renee', 'dana', 'keisha', 'sofia', 'grace'],
    oneClick: true,
    count: 214,
  },
]

/** The rally's tasks, from the protest template (`who`: whose it is; `due`: a day). */
export type Task = {
  slug: string
  title: string
  who: PersonId | null
  done: boolean
  due: string | null
}

export const RALLY_TASKS: Task[] = [
  ['permit', 'Get the permit for Union Square', 'keisha', true, '2026-11-25'],
  ['luma', 'Set up the Luma page', 'owen', true, '2026-11-26'],
  ['signs', 'Order signs and a banner', 'priya', false, '2026-12-05'],
  ['chants', 'Write chants and a short speech', 'luis', false, '2026-12-08'],
  ['press', 'Pitch local press', 'hannah', false, '2026-11-27'],
  ['local-groups', 'Post in local groups', 'dana', false, '2026-12-06'],
  ['speaker', 'Find a second speaker', 'keisha', false, '2026-12-04'],
  ['marshals', 'Recruit two marshals', 'marcus', false, '2026-12-10'],
  ['supplies', 'Water, first aid kit, sign-in sheet', null, false, '2026-12-12'],
  ['photos', 'Photos and video on the day', null, false, null],
  ['recap', 'Post the recap', null, false, null],
  ['thanks', 'Thank everyone who came', null, false, null],
].map(([slug, title, who, done, due]) => ({ slug, title, who, done, due }) as Task)

export const REACTIONS = ['👍', '❤️', '😂', '🎉', '🙏', '👀'] as const
export type Reaction = (typeof REACTIONS)[number]

/** What the hub writes into a channel itself (Spec 10). */
export type HubNote =
  | { kind: 'joined'; who: PersonId }
  | { kind: 'done'; who: PersonId; task: string }
  | { kind: 'overdue'; who: PersonId; task: string }

/**
 * A message. `conv` is a group's slug or a DM's id (`dmId`); `thread` the id of the message
 * it answers in a thread. `task`: it begins the discussion of that task of the rally (Spec 7).
 * `card`: a DM that begins with "Ask a question" names the team or project (Spec 15).
 * Mentions are written in the text as @ and a member's first name.
 */
export type Message = {
  id: string
  conv: string
  thread?: string
  by: PersonId | 'hub'
  at: string
  text: string
  hub?: HubNote
  task?: string
  announcement?: true
  card?: string
  reactions?: Partial<Record<Reaction, PersonId[]>>
  /** Changed by its author after it was sent (in the browser only). */
  edited?: true
}

/** A DM's id: the two people, in the order of their ids. */
export function dmId(a: PersonId, b: PersonId): string {
  return `dm:${[a, b].sort().join(':')}`
}

const day = (date: string, time: string) => `2026-${date}T${time}`

// The conversations. Written as four to eight volunteers plan a rally: short and uneven.
export const MESSAGES: Message[] = [
  // The rally's channel.
  {
    id: 'press',
    conv: 'raleigh-rally',
    by: 'hannah',
    at: day('11-23', '16:20'),
    task: 'press',
    text: 'Starting a list: N&O, WRAL, WUNC, Indy Week, the Technician at NC State. Does anyone know a reporter at any of these?',
  },
  {
    id: 'press-1',
    conv: 'raleigh-rally',
    thread: 'press',
    by: 'luis',
    at: day('11-23', '18:02'),
    text: 'my cousin’s friend is at WUNC, I’ll ask if she’d pass it on',
  },
  {
    id: 'press-2',
    conv: 'raleigh-rally',
    thread: 'press',
    by: 'hub',
    at: day('11-28', '09:00'),
    hub: { kind: 'overdue', who: 'hannah', task: 'press' },
    text: '',
  },
  {
    id: 'press-3',
    conv: 'raleigh-rally',
    thread: 'press',
    by: 'hannah',
    at: day('11-28', '11:47'),
    text: 'Sorry, rough week. Sending the pitch tonight. @Luis can you send me her email?',
  },
  {
    id: 'permit',
    conv: 'raleigh-rally',
    by: 'keisha',
    at: day('11-24', '09:14'),
    text: 'Permit came through!! Union Square, Sat Dec 13, 12 to 2. Up to 75 people, handheld signs only, nothing staked in the grass.',
    reactions: { '🎉': ['dana', 'owen', 'priya', 'luis'], '🙏': ['hannah'] },
  },
  {
    id: 'permit-done',
    conv: 'raleigh-rally',
    by: 'hub',
    at: day('11-24', '09:15'),
    hub: { kind: 'done', who: 'keisha', task: 'permit' },
    text: '',
  },
  {
    id: 'luma',
    conv: 'raleigh-rally',
    by: 'owen',
    at: day('11-24', '09:40'),
    text: 'nice. Luma page is up: https://lu.ma/raleigh-pause\nI put 12–2 and the square, change anything that’s wrong',
    reactions: { '👍': ['keisha', 'dana', 'priya'] },
  },
  {
    id: 'signs',
    conv: 'raleigh-rally',
    by: 'priya',
    at: day('11-25', '12:30'),
    task: 'signs',
    text: 'Quote from Capital Print: 30 foam board signs and one 8 ft banner, $412. Too much? Staples is cheaper but they want the files by Monday',
  },
  {
    id: 'signs-1',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'keisha',
    at: day('11-25', '13:02'),
    text: 'Too much. Do 20, people can make their own too',
  },
  {
    id: 'signs-2',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'dana',
    at: day('11-25', '13:10'),
    text: 'I can host a sign making night at mine. Thu the 11th? I have a mountain of cardboard from moving',
    reactions: { '❤️': ['priya', 'keisha'] },
  },
  {
    id: 'signs-3',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'priya',
    at: day('11-26', '08:51'),
    text: 'ok, 20 signs + the banner from Staples is $236. @Keisha does PFP pay that back or do I ask the group?',
  },
  {
    id: 'signs-4',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'keisha',
    at: day('11-26', '09:30'),
    text: 'Asked Renee, PFP pays. Keep the receipt',
  },
  {
    id: 'signs-5',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'priya',
    at: day('11-29', '17:05'),
    text: 'Ordered, pickup Dec 9. @Dana what should the banner say? Yours at the last one was good',
  },
  {
    id: 'rally-on',
    conv: 'raleigh-rally',
    by: 'keisha',
    at: day('11-27', '19:12'),
    announcement: true,
    text: 'The rally is on: Saturday Dec 13, 12:00, Union Square in front of the Capitol.\n\nBring a sign if you can, we’ll have 20. Sign making at Dana’s, Thu Dec 11 at 7.\n\nThe one ask this week: invite two people each.',
    reactions: { '👍': ['dana', 'owen', 'luis', 'hannah'], '🎉': ['priya'] },
  },
  {
    id: 'rally-on-1',
    conv: 'raleigh-rally',
    thread: 'rally-on',
    by: 'owen',
    at: day('11-27', '20:40'),
    text: 'invited my roommates. one maybe, one “depends on the weather” lol',
  },
  {
    id: 'rally-on-2',
    conv: 'raleigh-rally',
    thread: 'rally-on',
    by: 'dana',
    at: day('11-28', '08:15'),
    text: 'I’ll DM my address to whoever is coming Thursday',
  },
  {
    id: 'chants',
    conv: 'raleigh-rally',
    by: 'luis',
    at: day('11-28', '10:15'),
    task: 'chants',
    text: 'Draft chants are in the doc, add yours. I’m only attached to the first one\nhttps://docs.google.com/document/d/rally-chants',
  },
  {
    id: 'chants-1',
    conv: 'raleigh-rally',
    thread: 'chants',
    by: 'keisha',
    at: day('11-28', '10:31'),
    text: 'the one that rhymes pause with laws 😂 I love it',
  },
  {
    id: 'chants-2',
    conv: 'raleigh-rally',
    thread: 'chants',
    by: 'hannah',
    at: day('11-28', '12:02'),
    text: 'Can we have a couple that don’t rhyme? They get old after 20 minutes',
  },
  {
    id: 'marcus-joined',
    conv: 'raleigh-rally',
    by: 'hub',
    at: day('11-29', '16:02'),
    hub: { kind: 'joined', who: 'marcus' },
    text: '',
  },
  {
    id: 'marcus-hi',
    conv: 'raleigh-rally',
    by: 'marcus',
    at: day('11-29', '16:30'),
    text: 'hey all, Grace sent me this. I marshaled at the climate march last year, happy to do that here',
  },
  {
    id: 'marcus-yes',
    conv: 'raleigh-rally',
    by: 'keisha',
    at: day('11-29', '16:41'),
    text: '@Marcus amazing, it’s yours. Two marshals would be ideal, so bring a friend if you can',
    reactions: { '🙏': ['marcus'] },
  },

  // The Raleigh group's channel.
  {
    id: 'meetup',
    conv: 'raleigh',
    by: 'grace',
    at: day('11-22', '20:10'),
    text: 'Next meetup Tue Dec 2, 7pm, my place again. Mostly the rally, and who wants to do the deep canvassing training in January',
    reactions: { '👍': ['owen', 'dana', 'ellie'] },
  },
  {
    id: 'meetup-late',
    conv: 'raleigh',
    by: 'ellie',
    at: day('11-22', '20:31'),
    text: 'I’ll be late, 7:30ish',
  },
  {
    id: 'apex',
    conv: 'raleigh',
    by: 'owen',
    at: day('11-28', '21:14'),
    text: 'The N&O has a piece today on the data center planned in Apex, quotes a bunch of neighbors. Worth reaching out?',
  },
  {
    id: 'apex-1',
    conv: 'raleigh',
    thread: 'apex',
    by: 'ellie',
    at: day('11-28', '21:40'),
    text: 'I live like 2 miles from the site. I’ll go to the next county meeting',
  },
  {
    id: 'apex-2',
    conv: 'raleigh',
    thread: 'apex',
    by: 'grace',
    at: day('11-29', '09:05'),
    text: 'Yes, but careful how we frame it. We want a pause on frontier AI, we’re not the anti data center group',
  },
  {
    id: 'apex-3',
    conv: 'raleigh',
    thread: 'apex',
    by: 'owen',
    at: day('11-29', '09:20'),
    text: 'fair',
  },
  {
    id: 'sheet',
    conv: 'raleigh',
    by: 'grace',
    at: day('11-29', '18:20'),
    text: '@Dana could you bring the sign-in sheet on Tuesday? I lost ours',
  },

  // The national project: announcements only.
  {
    id: 'week',
    conv: 'call-your-senators',
    by: 'alex',
    at: day('11-24', '12:00'),
    announcement: true,
    text: 'Call your senators week starts Monday Dec 1. The script and both offices’ numbers are on the project page. Log your call there when you’re done, voicemail counts.',
    reactions: { '👍': ['sofia', 'grace', 'dana'] },
  },
  {
    id: 'week-1',
    conv: 'call-your-senators',
    thread: 'week',
    by: 'sofia',
    at: day('11-24', '14:22'),
    text: 'Does it count if I email instead? I really can’t do phone calls',
  },
  {
    id: 'week-2',
    conv: 'call-your-senators',
    thread: 'week',
    by: 'alex',
    at: day('11-24', '15:01'),
    text: '@Sofia Email is fine, log it as an email',
  },
  {
    id: 'script',
    conv: 'call-your-senators',
    by: 'alex',
    at: day('11-29', '15:00'),
    announcement: true,
    text: 'New version of the script, with a line on the US–China talks. Thanks to everyone who sent edits.',
  },

  // Direct messages.
  {
    id: 'dk-1',
    conv: dmId('dana', 'keisha'),
    by: 'keisha',
    at: day('11-26', '18:02'),
    text: 'hey, still ok to do the posting in local groups? no pressure if not',
  },
  {
    id: 'dk-2',
    conv: dmId('dana', 'keisha'),
    by: 'dana',
    at: day('11-26', '18:30'),
    text: 'yes! Reddit and Nextdoor this weekend. I’m not on Facebook though',
  },
  {
    id: 'dk-3',
    conv: dmId('dana', 'keisha'),
    by: 'keisha',
    at: day('11-26', '18:33'),
    text: 'perfect, Owen is',
  },
  {
    id: 'dp-1',
    conv: dmId('dana', 'priya'),
    by: 'priya',
    at: day('11-29', '17:30'),
    text: 'also, do you have a really big piece of cardboard? I want to try the banner text first. could pick it up tomorrow',
  },
  {
    id: 'dr-1',
    conv: dmId('dana', 'renee'),
    by: 'dana',
    at: day('11-12', '10:40'),
    text: 'Hi! Is there a guide on posting about events in local groups without sounding spammy?',
  },
  {
    id: 'dr-2',
    conv: dmId('dana', 'renee'),
    by: 'renee',
    at: day('11-12', '11:15'),
    text: 'There is: Social media basics, under Resources. Short version: post once, only in groups you’re actually in, and say who you are.',
  },
  {
    id: 'dr-3',
    conv: dmId('dana', 'renee'),
    by: 'dana',
    at: day('11-12', '11:18'),
    text: 'thank you!!',
  },
  {
    id: 'kr-1',
    conv: dmId('keisha', 'renee'),
    by: 'keisha',
    at: day('11-26', '09:12'),
    text: 'Quick one: can PFP pay Priya back for the rally signs? $236 at Staples',
  },
  {
    id: 'kr-2',
    conv: dmId('keisha', 'renee'),
    by: 'renee',
    at: day('11-26', '09:25'),
    text: 'Yes. Have her send me the receipt when she has it',
  },
  {
    id: 'kj-1',
    conv: dmId('jamal', 'keisha'),
    by: 'jamal',
    at: day('11-29', '18:05'),
    card: 'raleigh-rally',
    text: 'Hi, I’m in Chapel Hill and might come. Is it ok to bring my kids (8 and 11)? And is there parking close to the square?',
  },
]

/** How a member gets email from a channel (Spec 13); `mentions` is the default. */
export type Notify = 'all' | 'mentions' | 'announcements'

/**
 * The states (README, Addresses): who looks, what they read last (`seen`: per conversation,
 * or per thread by its first message's id, the time up to which they have read; what is not
 * named is read), their email settings that are not the default, and `dms`: the people they
 * have a DM page with besides those they have written with (an empty DM shows in no list).
 */
export const STATES = {
  member: {
    line: 'Dana, some weeks in: the Raleigh group, the rally, the national call week, three DMs, something unread of each kind.',
    me: 'dana',
    seen: {
      'raleigh-rally': day('11-29', '16:10'),
      signs: day('11-28', '20:00'),
      raleigh: day('11-29', '10:00'),
      'call-your-senators': day('11-28', '10:00'),
      [dmId('dana', 'priya')]: day('11-29', '12:00'),
    },
    notify: { 'call-your-senators': 'announcements' },
  },
  lead: {
    line: 'Keisha, who leads the rally: her announcement, Marcus joining, a question from Jamal, who is in no team, and deleting any message in her channel.',
    me: 'keisha',
    seen: {
      'raleigh-rally': day('11-29', '16:45'),
      raleigh: day('11-28', '12:00'),
      apex: day('11-28', '12:00'),
      [dmId('jamal', 'keisha')]: day('11-29', '12:00'),
    },
    notify: { 'raleigh-rally': 'all' },
  },
  new: {
    line: 'Tom, just accepted, in no team or project: Messages is empty, and he asks Keisha about the rally.',
    me: 'tom',
    seen: {},
    notify: {},
  },
} as const satisfies Record<
  string,
  {
    line: string
    me: PersonId
    seen: Record<string, string>
    notify: Partial<Record<string, Notify>>
  }
>

export type StateId = keyof typeof STATES
export const STATE_IDS = Object.keys(STATES) as StateId[]

export function isState(value: string): value is StateId {
  return Object.hasOwn(STATES, value)
}

/** A conversation as a state's person sees it. */
export type Conversation = {
  id: string
  /** Its address below `messages/`: a group's slug, or `dm/<the other's id>`. */
  page: string
  kind: 'team' | 'project' | 'dm'
  name: string
  /** A DM: the other person. */
  other: Person | null
  /** A channel: its group. */
  group: Group | null
  members: Person[]
  /** Whether the person may post announcements and delete any message here. */
  manages: boolean
  /** Only managers post (Spec 12). */
  announcementsOnly: boolean
  notify: Notify
  /** A DM begun from "Ask a question" that has no message yet: the card it starts with. */
  card: string | null
  messages: Message[]
}

export type View = {
  state: StateId
  me: Person
  conversations: Conversation[]
  /** The time up to which the person has read each conversation and thread. */
  seen: Record<string, string>
  groups: Group[]
  tasks: Task[]
}

export function viewOf(state: StateId): View {
  const { me: id, seen, notify } = STATES[state]
  const me = person(id)
  const settings: Partial<Record<string, Notify>> = notify
  const conversations: Conversation[] = []
  for (const group of GROUPS) {
    if (!group.members.includes(id)) continue
    conversations.push({
      id: group.slug,
      page: group.slug,
      kind: group.kind,
      name: group.name,
      other: null,
      group,
      members: group.members.map(person),
      manages: group.managers.includes(id),
      announcementsOnly: group.oneClick === true,
      notify: settings[group.slug] ?? 'mentions',
      card: null,
      messages: MESSAGES.filter((message) => message.conv === group.slug),
    })
  }
  // A DM with everyone, so that "Message" can open it anywhere (Spec 17); the new member's
  // with the rally's lead begins with the rally's card (Spec 15).
  for (const other of Object.keys(PEOPLE) as PersonId[]) {
    if (other === id) continue
    const conv = dmId(id, other)
    conversations.push({
      id: conv,
      page: `dm/${other}`,
      kind: 'dm',
      name: PEOPLE[other].name,
      other: person(other),
      group: null,
      members: [me, person(other)],
      manages: false,
      announcementsOnly: false,
      notify: 'mentions',
      card: state === 'new' && other === 'keisha' ? 'raleigh-rally' : null,
      messages: MESSAGES.filter((message) => message.conv === conv),
    })
  }
  return { state, me, conversations, seen: { ...seen }, groups: GROUPS, tasks: RALLY_TASKS }
}

// What is unread (Spec 8). Pure, so that Messages counts again in the browser as the member
// reads and writes: `seen` as in `View`; a message of their own is never unread.

/** The people a text mentions: an @ and the first name of one of `members`. */
export function mentionsIn(text: string, members: Person[]): PersonId[] {
  const names = [...text.matchAll(/@(\p{L}+)/gu)].map((match) => match[1].toLowerCase())
  return members
    .filter((member) => names.includes(member.name.split(' ')[0].toLowerCase()))
    .map((member) => member.id)
}

/** How many messages of a conversation, not in threads, came after the member last looked. */
export function unreadIn(conversation: Conversation, seen: Record<string, string>, me: PersonId) {
  const since = seen[conversation.id]
  if (!since) return 0
  return conversation.messages.filter(
    (message) => !message.thread && message.by !== me && message.at > since,
  ).length
}

/** The replies to a message in a thread. */
export function repliesTo(conversation: Conversation, root: string): Message[] {
  return conversation.messages.filter((message) => message.thread === root)
}

/** How many replies in a thread came after the member last looked at it. */
export function unreadReplies(
  conversation: Conversation,
  root: string,
  seen: Record<string, string>,
  me: PersonId,
) {
  const since = seen[root]
  if (!since) return 0
  return repliesTo(conversation, root).filter((reply) => reply.by !== me && reply.at > since).length
}

/** The threads the member wrote in or was mentioned in (Spec 8), as [conversation, first message]. */
export function followedThreads(conversations: Conversation[], me: PersonId) {
  return conversations.flatMap((conversation) =>
    conversation.messages
      .filter((root) => !root.thread && repliesTo(conversation, root.id).length > 0)
      .filter((root) =>
        [root, ...repliesTo(conversation, root.id)].some(
          (message) =>
            message.by === me ||
            mentionsIn(message.text, conversation.members).includes(me) ||
            (message.hub && message.hub.who === me && message.hub.kind === 'overdue'),
        ),
      )
      .map((root) => ({ conversation, root })),
  )
}

/**
 * The count beside the Messages tab: the conversations with an unread message outside threads,
 * and the member's threads with an unread reply. A thread counts on its own, as it does under
 * Threads, so that a channel's row stays plain once its own messages are read.
 */
export function unreadTotal(
  conversations: Conversation[],
  seen: Record<string, string>,
  me: PersonId,
): number {
  return (
    conversations.filter((conversation) => unreadIn(conversation, seen, me) > 0).length +
    followedThreads(conversations, me).filter(
      ({ conversation, root }) => unreadReplies(conversation, root.id, seen, me) > 0,
    ).length
  )
}

export function unreadConversations(view: View): number {
  return unreadTotal(view.conversations, view.seen, view.me.id)
}
