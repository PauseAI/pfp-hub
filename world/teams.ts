import type { PersonId } from './people'

// The invented teams. Three kinds: a local community (anyone creates one, anyone joins, no
// lead), a local group (recognized by People for a Pause, with a lead, joined by application)
// and a national team (a lead, joined by application).

export const TEAM_KINDS = {
  community: 'Local community',
  group: 'Local group',
  national: 'National team',
} as const

/**
 * What someone is in a team. Where one applies, being accepted makes a trial member and later
 * a member, with the same rights; `applied` is an application that waits.
 */
export type Role = 'lead' | 'member' | 'trial' | 'applied'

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
      'Started in October. So far we’ve put up stickers and run a table at the Saturday market, and we’re looking for a place to meet indoors this winter.',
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
