import type { PersonId } from './people'
import type { DocId } from './resources'

// The invented teams. Three kinds: a local community (anyone creates one, anyone joins, no
// lead), a local group (recognized by People for a Pause, with a lead, joined by application)
// and a national team (a lead, joined by application). The Lobbying team is not among them:
// it comes once volunteers have met their representatives.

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
 * trial team member and later a team member, with the same rights; `applied` is an application
 * that waits. The words differ from the hub's own "Trial member" and "Member" (`STANDINGS`),
 * which are about the first month in the hub.
 */
export const ROLES = {
  lead: 'Lead',
  member: 'Team member',
  trial: 'Trial team member',
  applied: 'Application sent',
} as const
export type Role = keyof typeof ROLES

export type Team = {
  slug: string
  name: string
  kind: keyof typeof TEAM_KINDS
  /** Its description in a line or two: on its card, and what its page opens with. */
  about: string
  /**
   * What its page says beyond that, in markdown: what the team does and who may want to apply.
   * Open for whoever is not in the team, folded away for its members.
   */
  more?: string
  /** A local team's town, and the ZIP code its miles are counted from. */
  town?: string
  zip?: string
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
    more: '### What we do\n\nA table at the downtown market every Saturday morning, a meeting on the first Tuesday of the month at Walt’s house, and a visit to our representative’s district office every few months.\n\n### Who should apply\n\nAnyone within reach of Greenville who can come to the meeting most months. Walt talks with everyone who applies.',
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
    more: '### What we do\n\nWe meet on the second Thursday of the month, and go to our representatives’ district offices in twos and threes.\n\n### Who should apply\n\nPeople in or near Madison who can make the monthly meeting. You don’t need any experience.',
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
    more: '### What we do\n\nA post on our accounts most days, the newsletter once a month, a blog post every few weeks, and answers to the reporters who write to us.\n\n### Who should apply\n\nPeople who write, edit, design or cut video and have two hours a week or more. You don’t need to have done it for a living. New team members start with short pieces that someone else edits.',
    docs: ['comms_handbook', 'posting_guide'],
    people: [
      { person: 'diane', role: 'lead' },
      { person: 'caleb', role: 'member' },
      { person: 'laura', role: 'trial' },
    ],
  },
  {
    slug: 'community-engagement',
    name: 'Community engagement team',
    kind: 'national',
    about: 'We welcome new volunteers, answer their questions and help local teams get going.',
    more: '### What we do\n\nWe host the weekly welcome call, answer questions on Discord and by email, and check in with new local communities in their first weeks.\n\n### Who should apply\n\nPeople who like talking to strangers and answer messages within a day. An hour or two a week is enough to start. If you’ve looked after volunteers, a club or a congregation, you know most of it already.',
    people: [
      { person: 'alicia', role: 'lead' },
      { person: 'tasha', role: 'member' },
      { person: 'nadia', role: 'trial' },
      { person: 'laura', role: 'applied' },
    ],
  },
] as const satisfies readonly Team[]

export type TeamSlug = (typeof TEAMS)[number]['slug']

/**
 * Getting started with local organizing: what a local community's page tells its members to do
 * first, in markdown, and the guide to read. There is no quest for it: Teams leads into a
 * community, and the community's page goes on from there.
 */
export const LOCAL_START = {
  title: 'Get started with local organizing',
  steps:
    '1. Read the guide below. It takes ten minutes.\n2. Open [People](/people). The nearest stand first, each with their Discord name. Message the ones within reach on Discord: say who you are, and ask whether they’d like to join or meet up.\n3. Pick a first project under “Start a team project” on this page, and split its tasks among you.',
  doc: 'local_organizing',
} as const satisfies { title: string; steps: string; doc: DocId }

/** What a local group is, to a community that may become one. */
export const LOCAL_GROUP =
  'A local group is recognized by People for a Pause: it has a lead, it is on our website, and it gets more of our help.'

/**
 * Leading a local group, which anyone in the hub applies for at the foot of Teams: what the
 * work is, and what the application asks.
 */
export const LEADING = {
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
