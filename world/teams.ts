import type { PersonId } from './people'
import type { DocId } from './resources'

// The invented teams. Three kinds: a local community (anyone creates one, anyone joins, no
// lead), a local group (recognized by People for a Pause, with a lead, joined by application)
// and a national team (a lead, joined by application).

export const TEAM_KINDS = {
  community: 'Local community',
  group: 'Local group',
  national: 'National team',
} as const

/** A community or a group: a team of one place, with its miles from the volunteer. */
export function isLocal(team: { kind: keyof typeof TEAM_KINDS }): boolean {
  return team.kind !== 'national'
}

/**
 * What someone is in a team, as the pages name it. Where one applies, being accepted makes a
 * trial member and later a member, with the same rights; `applied` is an application that waits.
 */
export const ROLES = {
  lead: 'Lead',
  member: 'Member',
  trial: 'Trial member',
  applied: 'Application sent',
} as const
export type Role = keyof typeof ROLES

export type Team = {
  slug: string
  name: string
  kind: keyof typeof TEAM_KINDS
  about: string
  /** A local team's town, and the ZIP code its miles are counted from. */
  town?: string
  zip?: string
  /**
   * The quest to start with, by its slug: open to everyone, and whoever has done it is
   * accepted sooner.
   */
  startQuest?: string
  /** The team's resources, which its members see. */
  docs?: readonly DocId[]
  people: readonly { person: PersonId; role: Role }[]
  /** The whole team exists only in the later states. */
  late?: true
}

export const TEAMS = [
  {
    slug: 'asheville',
    name: 'People for a Pause Asheville',
    kind: 'community',
    about:
      'For anyone in or near Asheville. We’re four people so far and are planning our first movie night.',
    town: 'Asheville, NC',
    zip: '28801',
    docs: ['asheville_notes', 'first_event'],
    people: [
      { person: 'laura', role: 'member' },
      { person: 'hannah', role: 'member' },
      { person: 'curtis', role: 'member' },
      { person: 'priya', role: 'member' },
    ],
    late: true,
  },
  {
    slug: 'greenville',
    name: 'People for a Pause Greenville',
    kind: 'group',
    about:
      'We meet on the first Tuesday of the month and run a table at the Saturday market downtown.',
    town: 'Greenville, SC',
    zip: '29609',
    people: [
      { person: 'walt', role: 'lead' },
      { person: 'tasha', role: 'member' },
    ],
  },
  {
    slug: 'madison',
    name: 'People for a Pause Madison',
    kind: 'group',
    about: 'We meet once a month and visit our representatives’ district offices together.',
    town: 'Madison, WI',
    zip: '53703',
    people: [
      { person: 'greg', role: 'lead' },
      { person: 'ruth', role: 'member' },
    ],
  },
  {
    slug: 'boise',
    name: 'People for a Pause Boise',
    kind: 'community',
    about:
      'Started in October. So far we’ve put up stickers around downtown, and we’re looking for a place to meet indoors this winter.',
    town: 'Boise, ID',
    zip: '83702',
    people: [
      { person: 'mei', role: 'member' },
      { person: 'emily', role: 'member' },
    ],
  },
  {
    slug: 'comms',
    name: 'Comms team',
    kind: 'national',
    about:
      'We write and publish what People for a Pause says in public: social media, the newsletter, blog posts and pitches to reporters.',
    startQuest: 'letter-to-the-editor',
    docs: ['comms_handbook', 'posting_guide'],
    people: [
      { person: 'diane', role: 'lead' },
      { person: 'caleb', role: 'member' },
      { person: 'laura', role: 'trial' },
    ],
  },
  {
    slug: 'lobbying',
    name: 'Lobbying team',
    kind: 'national',
    about:
      'We help volunteers meet their members of Congress and their staff, in the district and in Washington.',
    startQuest: 'meet-your-representative',
    people: [
      { person: 'rob', role: 'lead' },
      { person: 'darnell', role: 'member' },
      { person: 'curtis', role: 'trial' },
      { person: 'laura', role: 'applied' },
    ],
  },
  {
    slug: 'community-engagement',
    name: 'Community engagement team',
    kind: 'national',
    about: 'We welcome new volunteers, answer their questions and help local teams get going.',
    people: [
      { person: 'alicia', role: 'lead' },
      { person: 'tasha', role: 'member' },
      { person: 'nadia', role: 'trial' },
    ],
  },
] as const satisfies readonly Team[]

export type TeamSlug = (typeof TEAMS)[number]['slug']

/**
 * What a local team can start as a project of its own: each fills in the form that creates the
 * project, and has its how-to.
 */
export const SUGGESTIONS = [
  {
    slug: 'flyering',
    name: 'Flyering',
    line: 'An hour or two with flyers where people walk slowly.',
    doc: 'flyering',
  },
  {
    slug: 'tabling',
    name: 'Tabling',
    line: 'A table at a market, a library or a campus, with flyers and a sign-up sheet.',
    doc: 'tabling',
  },
  {
    slug: 'movie-night',
    name: 'Movie night',
    line: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    doc: 'movie_night',
  },
] as const satisfies readonly { slug: string; name: string; line: string; doc: DocId }[]

export type Suggestion = (typeof SUGGESTIONS)[number]

/** What a local group is, to a community that may become one. */
export const LOCAL_GROUP =
  'A local group is recognized by People for a Pause: it has a lead, it is on our website, and it gets more of our help.'

/**
 * Leading a local group, which anyone in the hub applies for at the foot of Teams: the time it
 * takes, what the work is, and what the application asks.
 */
export const LEADING = {
  time: '10–15 hours a week',
  about:
    'Leading a local group is a lot of work: expect 10–15 hours a week. You recruit members, run the meetings and a public event every month, and meet with your representatives’ offices.\n\nYou won’t do it alone. Group leads have regular calls with the other leads, and get resources and media support from us. We interview every applicant.\n\nMost groups start as a local community of three to five people. In your application, tell us where your group would be and who you could start with.',
  questions: [
    'Where would your group be based? (city, town or campus)',
    'Why do you want to lead a local group?',
    'What have you organized or led before? Events, campaigns, clubs, teams at work: anything counts.',
    'Do you know anyone nearby who might start the group with you?',
    'Leading a group takes 10–15 hours a week. Can you commit to that? Tell us about anything that might get in the way.',
    'A link to a public profile of yours, like LinkedIn or social media (optional)',
  ],
} as const
