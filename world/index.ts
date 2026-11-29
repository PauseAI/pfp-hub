// The invented world (README, The world): the one place people, teams, projects, tasks and
// messages come from. One moment, Sunday 2026-11-29 in the evening: the Raleigh group plans its
// rally of Dec 13. A state is one of four people looking at the hub at that moment (`STATES`),
// and `viewOf` gives a page what that person sees.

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

/** The towns: their state, and where they are, to count the miles between two people. */
const TOWNS: Record<string, [state: string, north: number, east: number]> = {
  Raleigh: ['NC', 35.78, -78.64],
  Durham: ['NC', 35.99, -78.9],
  Cary: ['NC', 35.79, -78.78],
  Garner: ['NC', 35.71, -78.61],
  'Wake Forest': ['NC', 35.98, -78.51],
  Apex: ['NC', 35.73, -78.85],
  'Chapel Hill': ['NC', 35.91, -79.06],
  Brooklyn: ['NY', 40.68, -73.94],
  Philadelphia: ['PA', 39.95, -75.17],
  Columbus: ['OH', 39.96, -83.0],
}

/** "Raleigh, NC". */
export function placeOf(town: string): string {
  return `${town}, ${TOWNS[town][0]}`
}

/** The miles between two towns, as the crow flies. */
export function milesBetween(a: string, b: string): number {
  const [, north1, east1] = TOWNS[a]
  const [, north2, east2] = TOWNS[b]
  const rad = Math.PI / 180
  const h =
    Math.sin(((north2 - north1) * rad) / 2) ** 2 +
    Math.cos(north1 * rad) * Math.cos(north2 * rad) * Math.sin(((east2 - east1) * rad) / 2) ** 2
  return 3959 * 2 * Math.asin(Math.sqrt(h))
}

/** What someone would like to help with: the tags of the hub's application, in its order. */
export const INTERESTS = {
  local_group: 'Starting or joining a local group',
  flyering: 'Flyering and tabling',
  events: 'Organizing events',
  lawmakers: 'Meeting lawmakers',
  writing: 'Writing',
  social_media: 'Social media',
  media: 'Media outreach',
  design: 'Graphic design',
  volunteers: 'Supporting volunteers',
} as const
export type Interest = keyof typeof INTERESTS

/**
 * What People and a profile say of a person besides name and town: where they stand in the
 * hub, what they would like to help with, what they wrote about themselves, and how many days
 * ago they were last in the hub.
 */
export type Profile = {
  standing: 'trial' | 'member' | 'admin'
  interests: Interest[]
  about: string
  active: number
}

export const PROFILES: Record<PersonId, Profile> = {
  dana: {
    standing: 'trial',
    interests: ['events', 'social_media', 'design'],
    about:
      'Moved to Raleigh in August. I design packaging for a living, so I end up making the signs.',
    active: 0,
  },
  keisha: {
    standing: 'member',
    interests: ['local_group', 'events', 'lawmakers'],
    about: 'ICU nurse at Duke. I was a steward in my union for six years.',
    active: 0,
  },
  tom: {
    standing: 'trial',
    interests: ['local_group', 'flyering'],
    about:
      'Retired physics teacher. My granddaughter asked what I was doing about AI and I had no answer.',
    active: 0,
  },
  grace: {
    standing: 'member',
    interests: ['local_group', 'lawmakers', 'volunteers'],
    about: 'I started the Raleigh group in September. Software engineer, two kids, not much sleep.',
    active: 0,
  },
  owen: {
    standing: 'member',
    interests: ['events', 'social_media'],
    about: 'PhD student at NC State. I keep the group’s Luma page and its Instagram.',
    active: 1,
  },
  priya: {
    standing: 'trial',
    interests: ['events', 'design'],
    about: 'Product designer. I read about this for two years before I did anything.',
    active: 0,
  },
  luis: {
    standing: 'member',
    interests: ['events', 'writing'],
    about: 'Grant writer. I’ll give the speech if nobody else wants to.',
    active: 1,
  },
  hannah: {
    standing: 'member',
    interests: ['writing', 'media'],
    about: 'Eight years at a small paper, now comms for a food bank.',
    active: 1,
  },
  marcus: {
    standing: 'trial',
    interests: ['flyering', 'events'],
    about: 'I coach youth soccer in Wake Forest and have marshaled three marches.',
    active: 0,
  },
  ellie: {
    standing: 'trial',
    interests: ['local_group', 'lawmakers'],
    about:
      'I live two miles from the data center site in Apex. Came to my first meetup in October.',
    active: 3,
  },
  jamal: {
    standing: 'trial',
    interests: ['flyering'],
    about: 'Dad of two. Weekends only.',
    active: 0,
  },
  renee: {
    standing: 'admin',
    interests: ['events', 'volunteers'],
    about:
      'I look after volunteers at People for a Pause. Before this I organized tenants in Brooklyn.',
    active: 0,
  },
  alex: {
    standing: 'member',
    interests: ['lawmakers', 'writing'],
    about: 'Four years in a Senate office. I run Call your senators week.',
    active: 0,
  },
  sofia: {
    standing: 'trial',
    interests: ['writing', 'social_media'],
    about: 'Sophomore at Ohio State. I’d rather write than call.',
    active: 5,
  },
}

/**
 * A team or a project: each has exactly one channel, named like it, whose members are its
 * members (Spec 5.1). `managers` may delete any message in it (Spec 13; the lead is one).
 * `oneClick`: anyone joins with one click; `count` is how many are in it, of whom `members`
 * are those the world names.
 * For its page: `what` it is in a word, its `description` (the first paragraph is the line on
 * its card), a team's `town`, a project's `time`
 * and the `team` whose project it is: whoever is not in it joins a team and a `oneClick`
 * project with one click, and a team's project from within the team.
 */
export type Group = {
  slug: string
  kind: 'team' | 'project'
  what: 'Local group' | 'Collab' | 'Quest'
  name: string
  description: string
  town?: string
  time?: string
  team?: string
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
    what: 'Local group',
    name: 'People for a Pause Raleigh',
    description:
      'We meet on the first Tuesday of the month at 7, at Grace’s.\n\nUntil Dec 13 most of what we do is the rally. In January some of us start the deep canvassing training.',
    town: 'Raleigh',
    lead: 'grace',
    managers: ['grace'],
    members: ['grace', 'dana', 'keisha', 'owen', 'hannah', 'ellie', 'luis', 'priya', 'marcus'],
  },
  {
    slug: 'raleigh-rally',
    kind: 'project',
    what: 'Collab',
    name: 'Raleigh rally, Dec 13',
    description:
      'A rally at Union Square, in front of the Capitol, on Sunday Dec 13 from 12 to 2.\n\nThe permit is for 75 people. We still need a second speaker, somebody for the supplies and someone who takes photos.',
    time: '2–3 hours a week',
    team: 'raleigh',
    lead: 'keisha',
    managers: ['keisha'],
    members: ['keisha', 'dana', 'owen', 'priya', 'luis', 'hannah', 'marcus'],
  },
  {
    slug: 'call-your-senators',
    kind: 'project',
    what: 'Quest',
    name: 'Call your senators week',
    description:
      'From Monday Nov 30 to Sunday Dec 6 we call both of our senators’ offices and ask them to back a treaty that bans superintelligence.\n\nWith the script a call takes five minutes, and voicemail counts.',
    time: '10 minutes',
    lead: 'alex',
    managers: ['alex', 'renee'],
    members: ['alex', 'renee', 'dana', 'keisha', 'sofia', 'grace'],
    oneClick: true,
    count: 214,
  },
]

/**
 * The rally's tasks, from the protest template (`who`: whose it is; `due`: a day; `body`: its
 * how-to; `steps`: short lines to tick, of which the first `ticked` are; `result`: where the
 * result of a task that is done is).
 */
export type Task = {
  slug: string
  title: string
  who: PersonId | null
  done: boolean
  due: string | null
  body: string
  steps?: string[]
  ticked?: number
  result?: string
}

export const RALLY_TASKS: Task[] = [
  {
    slug: 'permit',
    title: 'Get the permit for Union Square',
    who: 'keisha',
    done: true,
    due: '2026-11-25',
    body: 'Ask whoever owns the place which permit a rally needs there, and apply at least two weeks ahead. Ask what is allowed too: a megaphone, signs on sticks, a table.',
    result: 'Approved for up to 75 people, handheld signs only. I have the paper copy.',
  },
  {
    slug: 'luma',
    title: 'Set up the Luma page',
    who: 'owen',
    done: true,
    due: '2026-11-26',
    body: 'Create the event on Luma with the time, the place and a paragraph on why we rally. Everyone who invites people sends this link.',
    result: 'lu.ma/raleigh-pause',
  },
  {
    slug: 'signs',
    title: 'Order signs and a banner',
    who: 'priya',
    done: false,
    due: '2026-12-05',
    body: 'One sign for every third person is enough: many bring their own. Print shops want the files about a week ahead.',
    steps: ['Get two quotes', 'Order', 'Pick them up'],
    ticked: 2,
  },
  {
    slug: 'chants',
    title: 'Write chants and a short speech',
    who: 'luis',
    done: false,
    due: '2026-12-08',
    body: 'Six to eight chants on one page, and a speech of two minutes at most. Read both out loud before the day.',
  },
  {
    slug: 'press',
    title: 'Pitch local press',
    who: 'hannah',
    done: false,
    due: '2026-11-27',
    body: 'Write to local reporters a week before the rally and again the day before: the time, the place, and somebody they can call.',
    steps: ['List the outlets', 'Send the pitch', 'Write again the day before'],
    ticked: 1,
  },
  {
    slug: 'local-groups',
    title: 'Post in local groups',
    who: 'dana',
    done: false,
    due: '2026-12-06',
    body: 'Post the Luma link once in each local group you are in already: Reddit, Nextdoor, Facebook, a neighborhood list. Say who you are.',
  },
  {
    slug: 'speaker',
    title: 'Find a second speaker',
    who: 'keisha',
    done: false,
    due: '2026-12-04',
    body: 'Somebody from outside the group: a teacher, a pastor, a local official. Two minutes, like ours.',
  },
  {
    slug: 'marshals',
    title: 'Recruit two marshals',
    who: 'marcus',
    done: false,
    due: '2026-12-10',
    body: 'Marshals keep the sidewalk free and are the ones who talk to the police. They wear a vest and carry no sign.',
  },
  {
    slug: 'supplies',
    title: 'Water, first aid kit, sign-in sheet',
    who: null,
    done: false,
    due: '2026-12-12',
    body: 'Bring them on the day. The sign-in sheet is how we reach people afterwards, so bring pens that work.',
  },
  {
    slug: 'photos',
    title: 'Photos and video on the day',
    who: null,
    done: false,
    due: null,
    body: 'The crowd from far away, signs from close up, and 20 seconds of each chant. Ask before you photograph a face up close.',
  },
  {
    slug: 'recap',
    title: 'Post the recap',
    who: null,
    done: false,
    due: null,
    body: 'Within a day: how many came, three photos, what comes next.',
  },
  {
    slug: 'thanks',
    title: 'Thank everyone who came',
    who: null,
    done: false,
    due: null,
    body: 'Write to everyone on the sign-in sheet within two days, with the date of the next meetup.',
  },
]

/** A project's tasks: the rally's; the world's other projects have none. */
export function tasksOf(group: string): Task[] {
  return group === 'raleigh-rally' ? RALLY_TASKS : []
}

/**
 * The reactions a message's menu offers at once; the picker has all the standard emoji
 * (Spec 10, world/emoji.ts).
 */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '🙏', '👀']

/** What the hub writes into a channel itself (Spec 11). */
export type HubNote =
  | { kind: 'joined'; who: PersonId }
  | { kind: 'done'; who: PersonId; task: string }
  | { kind: 'overdue'; who: PersonId; task: string }

/**
 * A file or an image attached to a message (Spec 10): its name and size as the message shows
 * them; an image also its address, below the site's (`files/…`) or the browser's own (`blob:`)
 * for one attached in the browser.
 */
export type Attachment = { name: string; size: string; image?: string }

/**
 * A message. `conv` is a group's slug or a DM's id (`dmId`); `thread` the id of the message
 * it answers in a thread, and `alsoInChannel` that the reply was also sent to the channel, where
 * it stands as well (Spec 7). `task`: it begins the discussion of that task of the rally (Spec
 * 8). `card`: what a DM's first message is about: the team or project it was asked about from
 * "Ask a question" (Spec 14), or the feedback an admin answers (Spec 18, `FEEDBACK`). Mentions
 * are written in the text as @ and a member's first name, or `@channel` (Spec 10).
 */
export type Message = {
  id: string
  conv: string
  thread?: string
  alsoInChannel?: true
  by: PersonId | 'hub'
  at: string
  text: string
  hub?: HubNote
  task?: string
  card?: string
  file?: Attachment
  reactions?: Record<string, PersonId[]>
  /** Changed by its author after it was sent (in the browser only). */
  edited?: true
}

/** The kinds of feedback, in the form's order: `main`'s, and "Report someone" (Spec 18). */
export const FEEDBACK_KINDS = {
  question: 'Question',
  problem: 'Bug or problem',
  report: 'Report someone',
  other: 'Other feedback',
} as const
export type FeedbackKind = keyof typeof FEEDBACK_KINDS

/**
 * What came in through the Feedback button (Spec 17, 18), as admins read it: who sent it, from
 * which page of the hub (`page`, an address within a state), and, once an admin resolved it,
 * who did and when.
 */
export type Feedback = {
  id: string
  by: PersonId
  kind: FeedbackKind
  at: string
  page: string
  text: string
  resolved?: { by: PersonId; at: string }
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
    text: 'Permit came through!! Union Square, Sun Dec 13, 12 to 2. Up to 75 people, handheld signs only, nothing staked in the grass.',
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
    file: { name: 'Capital Print quote.pdf', size: '84 KB' },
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
    text: 'I can host a sign making night at mine. Thu the 10th? I have a mountain of cardboard from moving',
    reactions: { '❤️': ['priya', 'keisha'] },
  },
  {
    id: 'signs-3',
    conv: 'raleigh-rally',
    thread: 'signs',
    by: 'priya',
    at: day('11-26', '08:51'),
    text: 'ok, 20 signs + the banner from Staples is $236, proof below. @Keisha does PFP pay that back or do I ask the group?',
    file: { name: 'staples-proof.png', size: '1.2 MB', image: 'files/sign-proof.svg' },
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
    alsoInChannel: true,
    by: 'priya',
    at: day('11-29', '17:26'),
    text: 'Ordered, pickup Dec 9. @Dana what should the banner say? Yours at the last one was good',
  },
  {
    id: 'rally-on',
    conv: 'raleigh-rally',
    by: 'keisha',
    at: day('11-27', '19:12'),
    text: '@channel The rally is on: Sunday Dec 13, 12:00, Union Square in front of the Capitol.\n\nBring a sign if you can, we’ll have 20. Sign making at Dana’s, Thu Dec 10 at 7.\n\nThe one ask this week: invite two people each.',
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
    text: 'Next meetup Tue Dec 1, 7pm, my place again. Mostly the rally, and who wants to do the deep canvassing training in January',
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
    id: 'marcus-in',
    conv: 'raleigh',
    by: 'hub',
    at: day('11-29', '15:58'),
    hub: { kind: 'joined', who: 'marcus' },
    text: '',
  },
  {
    id: 'sheet',
    conv: 'raleigh',
    by: 'grace',
    at: day('11-29', '18:20'),
    text: '@Dana could you bring the sign-in sheet on Tuesday? I lost ours',
  },

  // The national project.
  {
    id: 'week',
    conv: 'call-your-senators',
    by: 'alex',
    at: day('11-24', '12:00'),
    text: '@channel Call your senators week starts Monday Nov 30. The script and both offices’ numbers are on the project page. Log your call there when you’re done, voicemail counts.',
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
    text: 'perfect, Owen can do Facebook',
  },
  {
    id: 'dp-1',
    conv: dmId('dana', 'priya'),
    by: 'priya',
    at: day('11-29', '17:30'),
    text: 'also, do you have a really big piece of cardboard? I want to try the banner text first. could pick it up tomorrow',
  },
  // Renee's answer to Dana's feedback, by "Reply in a DM" (Spec 18).
  {
    id: 'dr-2',
    conv: dmId('dana', 'renee'),
    by: 'renee',
    at: day('11-12', '11:15'),
    card: 'f-dana',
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

// Feedback, as the admins' page lists it: two open, one that Renee answered in a DM.
export const FEEDBACK: Feedback[] = [
  {
    id: 'f-tom',
    by: 'tom',
    kind: 'question',
    at: day('11-29', '19:02'),
    page: 'messages',
    text: 'Hello, I was accepted this afternoon. I’m retired, so I’m free most weekdays. Is there anything that needs doing during the week? Happy to drive to Raleigh.',
  },
  {
    id: 'f-sofia',
    by: 'sofia',
    kind: 'report',
    at: day('11-29', '13:40'),
    page: 'messages',
    text: 'a guy keeps DMing me links to his podcast. five times since Friday, I told him to stop on Saturday. his name is Dale Hutchins',
  },
  {
    id: 'f-dana',
    by: 'dana',
    kind: 'question',
    at: day('11-12', '10:40'),
    page: 'projects/raleigh-rally/tasks/local-groups',
    text: 'Hi! Is there a guide on posting about events in local groups without sounding spammy?',
    resolved: { by: 'renee', at: day('11-12', '11:16') },
  },
]

/**
 * How soon a message reaches a member by email who hasn't read it (Spec 12): in the one email
 * that goes out once something has been unread for 10 minutes, in the morning's email about the
 * day before, or never.
 */
export type Frequency = 'soon' | 'daily' | 'never'

/**
 * A member's email setting for a conversation: `mentions`, for mentions of them, `@channel`
 * and replies in a thread they wrote in, and `rest`, for everything else. A DM has one setting,
 * for all its messages: `mentions` (every message of a DM is for them).
 */
export type Notify = { mentions: Frequency; rest: Frequency }

export const DEFAULT_NOTIFY: Notify = { mentions: 'soon', rest: 'daily' }

/**
 * The states (README, Addresses): who looks, what they read last (`seen`: per conversation,
 * or per thread by its first message's id, the time up to which they have read; what is not
 * named is read) and their email settings that are not the default. The emails the prototype
 * shows (Spec 12): `emailed`, when the hub last sent them what had waited unread for ten
 * minutes, and `digest`, when their last morning's email came, which is about the day before.
 */
type State = {
  line: string
  me: PersonId
  seen: Record<string, string>
  notify: Partial<Record<string, Partial<Notify>>>
  emailed?: string
  digest?: string
}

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
    notify: { 'call-your-senators': { rest: 'never' } },
    emailed: day('11-29', '17:36'),
    digest: day('11-29', '08:00'),
  },
  lead: {
    line: 'Keisha, who leads the rally: Marcus joining, a question from Jamal, who is in no team, @channel, and deleting any message in her channel.',
    me: 'keisha',
    seen: {
      'raleigh-rally': day('11-29', '16:45'),
      raleigh: day('11-28', '12:00'),
      apex: day('11-28', '12:00'),
      [dmId('jamal', 'keisha')]: day('11-29', '12:00'),
    },
    notify: { 'raleigh-rally': { rest: 'soon' } },
    emailed: day('11-29', '18:15'),
  },
  new: {
    line: 'Tom, just accepted, in no team or project: Messages is empty; he asks Keisha about the rally, and the PFP team through Feedback.',
    me: 'tom',
    seen: {},
    notify: {},
  },
  admin: {
    line: 'Renee, an admin: Feedback, behind its button on Projects, with Tom’s question in it; Reply in a DM; her DM with Dana that began with Dana’s question.',
    me: 'renee',
    seen: { 'call-your-senators': day('11-29', '12:00') },
    notify: {},
  },
} as const satisfies Record<string, State>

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
  /** Whether the person may delete any message here: a manager or an admin (Spec 13). */
  manages: boolean
  notify: Notify
  /** A DM opened from "Ask a question" or "Reply in a DM": what the next message is about. */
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
  const settings: Partial<Record<string, Partial<Notify>>> = notify
  const notifyOf = (conv: string) => ({ ...DEFAULT_NOTIFY, ...settings[conv] })
  const admin = PROFILES[id].standing === 'admin'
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
      manages: admin || group.managers.includes(id),
      notify: notifyOf(group.slug),
      card: null,
      messages: MESSAGES.filter((message) => message.conv === group.slug),
    })
  }
  // A DM with everyone, so that "Message" can open it anywhere (Spec 16).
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
      notify: notifyOf(conv),
      card: null,
      messages: MESSAGES.filter((message) => message.conv === conv),
    })
  }
  return { state, me, conversations, seen: { ...seen }, groups: GROUPS, tasks: RALLY_TASKS }
}

// What is unread (Spec 9). Pure, so that Messages counts again in the browser as the member
// reads and writes: `seen` as in `View`; a message of their own is never unread.

/** The people a text mentions by name: an @ and the first name of one of `members`. */
export function mentionsIn(text: string, members: Person[]): PersonId[] {
  const names = [...text.matchAll(/@(\p{L}+)/gu)].map((match) => match[1].toLowerCase())
  return members
    .filter((member) => names.includes(member.name.split(' ')[0].toLowerCase()))
    .map((member) => member.id)
}

/** Whether a text mentions every member of its channel (Spec 10). */
export function mentionsChannel(text: string): boolean {
  return /(^|\s)@channel\b/.test(text)
}

/** Whether a message stands in its channel: one that isn't a reply, or a reply also sent there (Spec 7). */
export function inChannel(message: Message): boolean {
  return !message.thread || message.alsoInChannel === true
}

/** The messages that stand in a conversation, in the order they were written. */
export function channelMessages(conversation: Conversation): Message[] {
  return conversation.messages.filter(inChannel).sort((a, b) => a.at.localeCompare(b.at))
}

/** How many messages of a conversation that stand in it came after the member last looked. */
export function unreadIn(conversation: Conversation, seen: Record<string, string>, me: PersonId) {
  const since = seen[conversation.id]
  if (!since) return 0
  return conversation.messages.filter(
    (message) => inChannel(message) && message.by !== me && message.at > since,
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

/** The threads the member wrote in or was mentioned in (Spec 9), as [conversation, first message]. */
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
 * The count beside the Messages tab: the conversations with an unread message that stands in
 * them, and the member's threads with an unread reply. A thread counts on its own, as it does
 * under Threads, so that a channel's row stays plain once its own messages are read.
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

/** The groups a person may ask a question about (Spec 14): those they are not in that have a lead. */
export function askable(me: PersonId): Group[] {
  return GROUPS.filter((group) => group.lead && !group.members.includes(me))
}

// How a message reaches someone who isn't looking (Spec 12).

/**
 * Whether a message is one of "Mentions and replies" for the member: it mentions them or the
 * whole channel, it is a reply in a thread they wrote in, or the hub says that a task of theirs
 * is overdue (which mentions them). Every message of a DM is.
 */
export function isForMe(message: Message, conversation: Conversation, me: PersonId): boolean {
  if (conversation.kind === 'dm') return true
  if (message.hub) return message.hub.kind === 'overdue' && message.hub.who === me
  if (mentionsIn(message.text, conversation.members).includes(me)) return true
  if (mentionsChannel(message.text)) return true
  if (!message.thread) return false
  const root = conversation.messages.find((each) => each.id === message.thread)
  return [root, ...repliesTo(conversation, message.thread)].some(
    (each) => each && each.by === me && each.at < message.at,
  )
}

/** By which email a message reaches the member, as their setting for its conversation says; null: none. */
export function emailOf(
  message: Message,
  conversation: Conversation,
  me: PersonId,
): 'soon' | 'daily' | null {
  if (message.by === me) return null
  const frequency = isForMe(message, conversation, me)
    ? conversation.notify.mentions
    : conversation.notify.rest
  return frequency === 'never' ? null : frequency
}

/** A message in an email: with its conversation and, of a reply, the thread's first message. */
export type Emailed = { message: Message; conversation: Conversation; root: Message | null }

/** The messages of a time that reach a state's person by one kind of email, in the order written. */
function emailed(view: View, kind: 'soon' | 'daily', when: (at: string) => boolean): Emailed[] {
  return view.conversations
    .flatMap((conversation) =>
      conversation.messages
        .filter(
          (message) => when(message.at) && emailOf(message, conversation, view.me.id) === kind,
        )
        .map((message) => ({
          message,
          conversation,
          root: conversation.messages.find((root) => root.id === message.thread) ?? null,
        })),
    )
    .sort((a, b) => a.message.at.localeCompare(b.message.at))
}

/** The email a state's person got last about what had been unread for ten minutes, if any. */
export function unreadEmail(view: View): { sent: string; items: Emailed[] } | null {
  const { emailed: sent }: State = STATES[view.state]
  if (!sent) return null
  const waited = (at: string) => Date.parse(sent) - Date.parse(at)
  const items = emailed(view, 'soon', (at) => waited(at) > 0 && waited(at) <= 10 * 60_000)
  return { sent, items }
}

/** A state's person's last morning email about the day before, by conversation, if they got one. */
export function digestEmail(
  view: View,
): { sent: string; conversations: { conversation: Conversation; items: Emailed[] }[] } | null {
  const { digest: sent }: State = STATES[view.state]
  if (!sent) return null
  const day = new Date(Date.parse(sent.slice(0, 10)) - 86_400_000).toISOString().slice(0, 10)
  const items = emailed(view, 'daily', (at) => at.startsWith(day))
  const conversations = view.conversations
    .map((conversation) => ({
      conversation,
      items: items.filter((item) => item.conversation === conversation),
    }))
    .filter((each) => each.items.length > 0)
  return { sent, conversations }
}
