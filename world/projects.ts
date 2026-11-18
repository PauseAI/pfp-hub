import type { PersonId } from './people'
import type { DocId } from './resources'

// The invented projects. A quest is a project whose steps everyone goes through; a collab is
// one where people work on one goal, each with tasks of their own.

export const PROJECT_KINDS = { quest: 'Quest', collab: 'Collab' } as const

/** A quest's step. Its page: the how-to, the link to act on, the resources, Mark done. */
export type Step = {
  title: string
  /** The time it takes. */
  minutes: number
  /** The how-to, in markdown. A link into the hub is the page's address in a state: `/teams`. */
  body: string
  /**
   * The link to act on. With `to` it opens a page of the hub (its address in a state); without,
   * it leaves the hub and is made up. `discord`: Discord's own button.
   */
  action?: { label: string; to?: string; discord?: true }
  /** Google Docs to read for it. */
  docs?: readonly DocId[]
  /** A workshop, by its day: it can also be done by watching its recording. */
  workshop?: string
  /** A step to report back: what it asks. */
  report?: string
}

/** A collab's task: whose it is, or nobody's yet. */
export type Task = { title: string; who?: PersonId; done?: true }

export type Project = {
  slug: string
  name: string
  kind: keyof typeof PROJECT_KINDS
  /** Its description: the line on its card, and what its page opens with. */
  line: string
  /** What its page says beyond that line, in markdown. */
  about?: string
  /** The time it takes, as its card says it. */
  time: string
  /** The team whose project it is, by its slug. */
  team?: string
  /** Who created it; none for those the core team set up. */
  creator?: PersonId
  /** Joined with one click, or by application: as its creator set. */
  join: 'open' | 'application'
  /** What an application to it asks, if its creator set questions; without any, applying is one click. */
  questions?: readonly string[]
  /**
   * `listed`: among the projects everyone can browse, with a Discord channel of its own.
   * `unlisted`: reached through its team, whose channel it is talked about in, or an invitation.
   * `waiting`: its creator asked to list it, and the core team has not approved it yet: until
   * then only its creator and whoever they invited see it.
   */
  listing: 'listed' | 'unlisted' | 'waiting'
  /** A quest's steps, in order. */
  steps?: readonly Step[]
  /** A collab's tasks, and its members; its creator is one of them. */
  tasks?: readonly Task[]
  members?: readonly PersonId[]
  /** A collab's Google Docs. */
  docs?: readonly DocId[]
  /** How its creator ended it: it is among the past projects, and nothing of it is deleted. */
  ended?: 'done' | 'cancelled'
  /**
   * `community`: nobody joins it. Whoever creates or joins a local community is in it, and
   * nobody else sees it.
   */
  enrolls?: 'community'
  /** Exists only in the later states (world/index.ts). */
  late?: true
}

export const ENDINGS = { done: 'Done', cancelled: 'Cancelled' } as const

const OPEN_TEAMS = { label: 'Open Teams', to: 'teams' } as const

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
      {
        title: 'Join our Discord',
        minutes: 5,
        body: 'Discord is where we talk day to day. Connect your account and you’re in our server, in the channel for everyone. A team’s channel opens to you when you join it, and so does the channel of a project that is listed for everyone.',
        action: { label: 'Connect Discord', discord: true },
      },
      {
        title: 'RSVP to an event',
        minutes: 5,
        body: 'Every week we meet new volunteers on a video call. You introduce yourself and say why you care, we tell you what People for a Pause does, and we take one action together. Workshops and local meetups are on the same calendar.\n\nPick a date on Luma and RSVP. If you’ve been to one of our events already, mark this done.',
        action: { label: 'See our events' },
      },
      {
        title: 'Get started with local organizing',
        minutes: 10,
        body: '1. Open [Teams](/teams). “Get started with local organizing” stands on top, with the local teams within 50 miles of you.\n2. Join one of them. If there is none, create your local community: it takes a minute, and people who sign up near you will find it.\n3. With a community comes the quest “Getting started with local organizing”. You’ll find it among your projects.',
        action: OPEN_TEAMS,
      },
      {
        title: 'Find a project or a team',
        minutes: 15,
        body: 'Look through [the national projects](/projects/browse) you can join. A quest is a set of steps you go through yourself; in a collab you take tasks and work on one goal with others. The national teams are in [Teams](/teams): Comms and Community engagement.\n\nJoin a project or apply to a team, then mark this done.',
        action: { label: 'Browse national projects', to: 'projects/browse' },
      },
      {
        title: 'Write to your members of Congress',
        minutes: 2,
        body: '1. Open ControlAI’s tool and enter your address. It finds your representative and your two senators.\n2. It drafts the message for you. Add a sentence in your own words: personal messages count more.\n3. Sign and send. Their staff log your position and brief the lawmaker.',
        action: { label: 'Open act.controlai.org' },
      },
    ],
  },
  {
    slug: 'local-organizing',
    name: 'Getting started with local organizing',
    kind: 'quest',
    line: 'What to do first in your local community.',
    time: 'About 1 hour',
    join: 'open',
    listing: 'unlisted',
    enrolls: 'community',
    steps: [
      {
        title: 'Read the guide',
        minutes: 10,
        body: 'The guide says what a local community does in its first weeks, and in what order.',
        docs: ['local_organizing'],
      },
      {
        title: 'Message the people near you',
        minutes: 20,
        body: '1. Open [People](/people). The nearest stand first, each with their Discord name.\n2. Message the ones within reach on Discord: say who you are, and ask whether they’d like to join or meet up.',
        action: { label: 'Open People', to: 'people' },
      },
      {
        title: 'Create your first team project',
        minutes: 10,
        body: '1. Open your community’s page in [Teams](/teams) and choose “Create team project”.\n2. Pick a template, like Flyering or Movie night. It brings the tasks and the how-to.\n3. Split the tasks among you.',
        action: OPEN_TEAMS,
      },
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
      {
        title: 'Join the workshop or watch its recording',
        minutes: 60,
        workshop: '2026-12-03',
        body: 'We go through the AI news of the last few weeks and practice bringing it up: with someone who has never thought about AI, and with someone who thinks it’s all hype.\n\nThe workshop is at 8 pm ET. The recording of the last one runs 45 minutes.',
        action: { label: 'RSVP' },
      },
      {
        title: 'Pick a news story',
        minutes: 15,
        body: '1. Open this month’s list of stories.\n2. Pick one you could bring up at dinner, such as a new model or something a lab’s own researchers said.\n3. Read it, and write down in one sentence why it worries you.',
        docs: ['news_stories'],
      },
      {
        title: 'Talk to three friends',
        minutes: 60,
        body: 'Think of three people you’ll see or call this week. Bring up your story with each, and ask what they make of it before you say what you think.\n\nIf one of them wants to do something, send them our signup link.',
        docs: ['conversation_guide'],
      },
      {
        title: 'Report back',
        minutes: 5,
        body: 'Tell us how the three conversations went. What people answered goes into the next workshop.',
        report: 'Who did you talk to, and how did they react?',
      },
    ],
  },
  {
    slug: 'meet-your-representative',
    name: 'Meet your representative',
    kind: 'quest',
    line: 'Ask for a meeting with your member of Congress or their staff, and go.',
    time: '4–6 hours over a few weeks',
    join: 'open',
    listing: 'listed',
    steps: [
      {
        title: 'Read the resources',
        minutes: 30,
        body: '1. Read the meeting guide. It covers who you’ll meet in a district office and what to ask for.\n2. Read the one-page handout, which you’ll leave behind.',
        docs: ['meeting_guide', 'handout'],
      },
      {
        title: 'Ask for a meeting',
        minutes: 20,
        body: '1. Find your representative’s district office on their website.\n2. Send the meeting request, as a constituent, with two or three dates.\n3. If nobody has answered after a week, call the office and ask for the scheduler.',
        action: { label: 'Open house.gov' },
        docs: ['meeting_request'],
      },
      {
        title: 'Go to the meeting',
        minutes: 60,
        body: '1. Go with one or two other constituents if you can. [People](/people) shows who lives near you.\n2. Say who you are and why you care, then make the ask from the meeting guide.\n3. Leave the handout, and ask who in the office handles AI policy.',
      },
      {
        title: 'Report back',
        minutes: 10,
        body: 'We log every meeting and follow up with the office.',
        report: 'Who did you meet, what did they say, and what did they ask you for?',
      },
    ],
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
    tasks: [
      { title: 'Answer the comments on Monday’s post', who: 'diane', done: true },
      { title: 'Draft next week’s five posts', who: 'caleb' },
      { title: 'Cut a 30-second clip from the Senate hearing' },
    ],
    members: ['diane', 'caleb'],
    docs: ['posting_guide'],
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
    tasks: [
      { title: 'Pitch the Greenville market table to the local paper', who: 'diane' },
      { title: 'List the tech and politics reporters at 20 regional papers' },
      { title: 'Write a press release that local teams can fill in' },
    ],
    members: ['diane'],
    docs: ['press_list'],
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
    tasks: [
      { title: 'Send the November issue', who: 'diane', done: true },
      { title: 'Write the volunteer story for the December issue', who: 'laura' },
      { title: 'Collect December’s events from the local teams', who: 'caleb' },
      { title: 'Proofread the December issue' },
    ],
    members: ['diane', 'caleb', 'laura'],
    docs: ['newsletter_plan'],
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
    tasks: [
      { title: 'Write up what three district offices told our volunteers', who: 'caleb' },
      { title: 'Find a volunteer to write about their first table' },
    ],
    members: ['caleb'],
    docs: ['blog_style'],
  },
  // One project each of the Community engagement team and the Greenville group.
  {
    slug: 'welcome-calls',
    name: 'Welcome calls',
    kind: 'collab',
    line: 'The weekly video call where new volunteers introduce themselves and take one action together.',
    time: '1–2 hours a week',
    team: 'community-engagement',
    creator: 'alicia',
    join: 'open',
    listing: 'unlisted',
    tasks: [
      { title: 'Host this week’s call', who: 'alicia' },
      { title: 'Write to everyone who came last week', who: 'nadia' },
      { title: 'Host the call on December 2' },
    ],
    members: ['alicia', 'nadia'],
  },
  {
    slug: 'saturday-market-table',
    name: 'Saturday market table',
    kind: 'collab',
    line: 'Our table at the downtown market, every Saturday morning.',
    time: '3 hours on a Saturday',
    team: 'greenville',
    creator: 'walt',
    join: 'open',
    listing: 'unlisted',
    tasks: [
      { title: 'Print 200 flyers', who: 'tasha', done: true },
      { title: 'Staff the table on November 21', who: 'walt' },
      { title: 'Staff the table on November 28' },
    ],
    members: ['walt', 'tasha'],
    docs: ['tabling', 'signup_sheet'],
  },
  {
    slug: 'movie-night',
    name: 'Movie night',
    kind: 'collab',
    line: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    time: 'One evening, and some planning',
    team: 'asheville',
    creator: 'laura',
    join: 'open',
    listing: 'unlisted',
    tasks: [
      { title: 'Pick the film and get the license to show it', who: 'hannah', done: true },
      { title: 'Book a room', who: 'laura' },
      { title: 'Design the poster', who: 'priya' },
      { title: 'Put up 30 posters' },
      { title: 'Bring a projector and snacks' },
    ],
    members: ['hannah', 'laura', 'priya'],
    docs: ['movie_night'],
    late: true,
  },
  {
    slug: 't-shirts-and-stickers',
    name: 'T-shirts and stickers',
    kind: 'collab',
    line: 'Design and order our first run of merch.',
    about:
      'Local teams keep asking for shirts to wear at tables. We want three designs, a vote, and one order that every team can add to.',
    time: 'A few hours in all',
    creator: 'mei',
    join: 'application',
    questions: [
      'What would you like to do in this project?',
      'Have you designed or ordered merch before?',
    ],
    listing: 'listed',
    tasks: [
      { title: 'Get quotes from two print shops', who: 'mei', done: true },
      { title: 'Draw three shirt designs to vote on', who: 'priya' },
      { title: 'Set up the order form' },
    ],
    members: ['mei', 'priya'],
    docs: ['print_shops'],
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
    tasks: [
      { title: 'Write the first draft of the talk', who: 'laura' },
      { title: 'Ask a pastor and a Rotary chair what their people would ask', who: 'hannah' },
      { title: 'Make a one-page handout to leave behind' },
    ],
    members: ['laura', 'hannah'],
    late: true,
  },
  // Two that have ended.
  {
    slug: 'a-flyer-for-county-fairs',
    name: 'A flyer for county fairs',
    kind: 'collab',
    line: 'One page for fair booths, with room for a local team’s name and meeting time.',
    time: 'A few hours in all',
    creator: 'walt',
    join: 'open',
    listing: 'listed',
    tasks: [
      { title: 'Write the text', who: 'tasha', done: true },
      { title: 'Lay it out', who: 'priya', done: true },
      { title: 'Try it at the Greenville market', who: 'walt', done: true },
    ],
    members: ['walt', 'tasha', 'priya'],
    ended: 'done',
  },
  {
    slug: 'senate-hearing-phone-bank',
    name: 'Senate hearing phone bank',
    kind: 'collab',
    line: 'Calls to the committee members’ offices in the week before the hearing.',
    time: 'An hour a week',
    creator: 'rob',
    join: 'application',
    listing: 'listed',
    tasks: [
      { title: 'Write the call script', who: 'rob', done: true },
      { title: 'Collect the offices’ phone numbers', who: 'darnell' },
      { title: 'Find ten callers' },
    ],
    members: ['rob', 'darnell'],
    ended: 'cancelled',
  },
] as const satisfies readonly Project[]

export type ProjectSlug = (typeof PROJECTS)[number]['slug']
export type QuestSlug = Extract<(typeof PROJECTS)[number], { kind: 'quest' }>['slug']

/** The quest everyone is in from the first minute: nobody joins it, and it is where to start. */
export const START: ProjectSlug = 'get-started'

/**
 * What a project can be created from: a template fills in the form that creates it and brings
 * its tasks and its how-to along.
 */
export const TEMPLATES = [
  {
    slug: 'flyering',
    name: 'Flyering',
    line: 'An hour or two with flyers where people walk slowly.',
    doc: 'flyering',
    tasks: [
      'Pick a place and a time',
      'Make the flyer and print 50',
      'Hand them out',
      'Write down what people asked',
    ],
  },
  {
    slug: 'tabling',
    name: 'Tabling',
    line: 'A table at a market, a library or a campus, with flyers and a sign-up sheet.',
    doc: 'tabling',
    tasks: [
      'Ask for a spot',
      'Print flyers and the sign-up sheet',
      'Bring a table and a sign',
      'Staff the table',
      'Write to everyone on the sheet',
    ],
  },
  {
    slug: 'movie-night',
    name: 'Movie night',
    line: 'A film and a talk afterwards, for people who haven’t heard of us yet.',
    doc: 'movie_night',
    tasks: [
      'Pick the film and get the license to show it',
      'Book a room',
      'Design the poster',
      'Put up 30 posters',
      'Bring a projector and snacks',
    ],
  },
] as const satisfies readonly {
  slug: string
  name: string
  line: string
  doc: DocId
  tasks: readonly string[]
}[]

export type Template = (typeof TEMPLATES)[number]

/** The projects the hub recommends to everyone, in this order. */
export const RECOMMENDED: readonly ProjectSlug[] = ['talk-to-friends', 'meet-your-representative']
