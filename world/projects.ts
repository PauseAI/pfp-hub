import type { PersonId } from './people'

// The invented projects. A quest is a project whose steps everyone goes through; a collab is
// one where people work on one goal, each with tasks of their own.

export const PROJECT_KINDS = { quest: 'Quest', collab: 'Collab' } as const

export type Project = {
  slug: string
  name: string
  kind: keyof typeof PROJECT_KINDS
  /** The line of description on its card. */
  line: string
  /** The time it takes, as its card says it. */
  time: string
  /** The team whose project it is, by its slug. */
  team?: string
  /** Who created it; none for those the core team set up. */
  creator?: PersonId
  /** Joined with one click, or by application: as its creator set. */
  join: 'open' | 'application'
  /**
   * `listed`: among the projects everyone can browse. `unlisted`: reached through its team or
   * an invitation. `waiting`: its creator asked to list it, and the core team has not approved
   * it yet: until then only its creator and whoever they invited see it.
   */
  listing: 'listed' | 'unlisted' | 'waiting'
  /** A quest's steps, by their titles, in order. */
  steps?: readonly string[]
  /** A collab's members; its creator is one of them. */
  members?: readonly PersonId[]
  /** Exists only in the later states (world/index.ts). */
  late?: true
}

export const PROJECTS = [
  {
    slug: 'get-started',
    name: 'Get started',
    kind: 'quest',
    line: 'The first things to do in the hub.',
    time: 'About 1 hour',
    join: 'open',
    listing: 'listed',
    steps: [
      'Join our Discord',
      'RSVP to an event',
      'Join or create your local team',
      'Find a project or a team',
      'Write to your members of Congress',
    ],
  },
  {
    slug: 'start-organizing-locally',
    name: 'Start organizing locally',
    kind: 'quest',
    line: 'From your first flyer to a recognized local group.',
    time: '2–3 hours a week',
    join: 'open',
    listing: 'listed',
    steps: [
      'Create or join your local community',
      'Join the training call',
      'Go flyering',
      'Run a table',
      'Hold your first event',
      'Report back',
      'Apply to become a local group',
    ],
  },
  {
    slug: 'talk-to-friends',
    name: 'Talk to friends about AI risk news',
    kind: 'quest',
    line: 'A workshop on bringing up AI risk with people you know, then three conversations.',
    time: '3 hours',
    join: 'open',
    listing: 'listed',
    steps: [
      'Join the workshop or watch its recording',
      'Pick a news story',
      'Talk to three friends',
      'Report back',
    ],
  },
  {
    slug: 'meet-your-representative',
    name: 'Meet your representative',
    kind: 'quest',
    line: 'Ask for a meeting with your member of Congress or their staff, and go.',
    time: '4–6 hours over a few weeks',
    team: 'lobbying',
    join: 'open',
    listing: 'listed',
    steps: [
      'Read the resources',
      'Ask for a meeting',
      'Meet',
      'Report back',
      'Apply to the Lobbying team',
    ],
  },
  {
    slug: 'letter-to-the-editor',
    name: 'Write a letter to the editor',
    kind: 'quest',
    line: 'Get 150 words on AI risk into your local paper.',
    time: '2 hours',
    team: 'comms',
    join: 'open',
    listing: 'listed',
    steps: ['Read the guide', 'Pick a recent story', 'Write and send your letter', 'Report back'],
  },
  // The Comms team's areas are its projects.
  {
    slug: 'social-media',
    name: 'Social media',
    kind: 'collab',
    line: 'Posts for our accounts, every week.',
    time: '2–3 hours a week',
    team: 'comms',
    creator: 'diane',
    join: 'open',
    listing: 'unlisted',
    members: ['diane', 'caleb'],
  },
  {
    slug: 'media-outreach',
    name: 'Media outreach',
    kind: 'collab',
    line: 'Pitching reporters and answering their requests.',
    time: '2–3 hours a week',
    team: 'comms',
    creator: 'diane',
    join: 'open',
    listing: 'unlisted',
    members: ['diane'],
  },
  {
    slug: 'newsletter',
    name: 'Newsletter',
    kind: 'collab',
    line: 'The monthly email to everyone who signed up.',
    time: '3–4 hours a month',
    team: 'comms',
    creator: 'diane',
    join: 'open',
    listing: 'unlisted',
    members: ['diane', 'caleb', 'laura'],
  },
  {
    slug: 'blog-posts',
    name: 'Blog posts',
    kind: 'collab',
    line: 'Longer pieces for the website.',
    time: '4–5 hours a post',
    team: 'comms',
    creator: 'diane',
    join: 'open',
    listing: 'unlisted',
    members: ['caleb'],
  },
  {
    slug: 'movie-night',
    name: 'Movie night',
    kind: 'collab',
    line: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    time: 'One evening, and some planning',
    team: 'asheville',
    creator: 'hannah',
    join: 'open',
    listing: 'unlisted',
    members: ['hannah', 'laura', 'priya'],
    late: true,
  },
  {
    slug: 't-shirts-and-stickers',
    name: 'T-shirts and stickers',
    kind: 'collab',
    line: 'Design and order our first run of merch.',
    time: 'A few hours in all',
    creator: 'mei',
    join: 'application',
    listing: 'listed',
    members: ['mei', 'priya'],
  },
  {
    slug: 'a-talk-for-churches-and-civic-clubs',
    name: 'A talk for churches and civic clubs',
    kind: 'collab',
    line: 'Twenty minutes on AI risk that any of us can give at a church or a club lunch.',
    time: 'A few evenings',
    creator: 'laura',
    join: 'open',
    listing: 'waiting',
    members: ['laura', 'hannah'],
    late: true,
  },
] as const satisfies readonly Project[]

export type ProjectSlug = (typeof PROJECTS)[number]['slug']

/** The projects the hub recommends to everyone, in this order. */
export const RECOMMENDED: readonly ProjectSlug[] = [
  'start-organizing-locally',
  'talk-to-friends',
  'meet-your-representative',
]
