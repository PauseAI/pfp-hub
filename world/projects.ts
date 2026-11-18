import type { PersonId } from './people'
import type { DocId } from './resources'
import { LOCAL_GROUP } from './teams'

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
  /**
   * `listed`: among the projects everyone can browse. `unlisted`: reached through its team or
   * an invitation. `waiting`: its creator asked to list it, and the core team has not approved
   * it yet: until then only its creator and whoever they invited see it.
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
        body: 'Discord is where we talk day to day. Connect your account and you’re in our server, in the channel for everyone. A team’s or a project’s channel opens to you when you join it.',
        action: { label: 'Connect Discord', discord: true },
      },
      {
        title: 'RSVP to an event',
        minutes: 5,
        body: 'Every week we meet new volunteers on a video call. You introduce yourself and say why you care, we tell you what People for a Pause does, and we take one action together. Workshops and local meetups are on the same calendar.\n\nPick a date on Luma and RSVP. If you’ve been to one of our events already, mark this done.',
        action: { label: 'See our events' },
      },
      {
        title: 'Join or create your local team',
        minutes: 10,
        body: '1. Open [Teams](/teams). The local teams within 50 miles of you stand first, the nearest on top.\n2. Join one of them.\n3. If there is none, create your local community. It takes a minute, and people who sign up near you will find it.',
        action: OPEN_TEAMS,
      },
      {
        title: 'Find a project or a team',
        minutes: 15,
        body: 'Look through [the projects you can join](/projects/browse). A quest is a set of steps you go through yourself; in a collab you take tasks and work on one goal with others. The three national teams are in [Teams](/teams): Comms, Lobbying and Community engagement.\n\nJoin a project or apply to a team, then mark this done.',
        action: { label: 'Browse projects', to: 'projects/browse' },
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
    slug: 'start-organizing-locally',
    name: 'Start organizing locally',
    kind: 'quest',
    line: 'From your first flyer to a recognized local group.',
    about:
      'The first steps are for one or two people and an afternoon each. Leading a group comes last, if you want it.',
    time: '2–3 hours a week',
    join: 'open',
    listing: 'listed',
    steps: [
      {
        title: 'Create or join your local community',
        minutes: 10,
        body: 'A local community is how people near you find you, and where you plan things together.\n\n1. Open [Teams](/teams) and see whether there is a local team within 50 miles of you.\n2. If there is, join it. If not, create your local community: it is named after your town.',
        action: OPEN_TEAMS,
      },
      {
        title: 'Join the training call',
        minutes: 60,
        workshop: '2026-11-24',
        body: 'An hour on video with the Community engagement team. They show how to flyer and run a table and what to say when someone stops, and you hear what other communities have tried.\n\nThe call is at 8 pm ET, every other Tuesday.',
        action: { label: 'RSVP' },
      },
      {
        title: 'Go flyering',
        minutes: 90,
        body: '1. Make a flyer with the flyer creator in [Resources](/resources) and print 50.\n2. Pick a place where people walk slowly, like a farmers market or the library steps.\n3. Go for an hour, with a second person if you can. The guide has an opening line, and answers to the five questions you’ll hear most.',
        docs: ['flyering'],
      },
      {
        title: 'Run a table',
        minutes: 180,
        body: '1. Ask the market, the library or the student union for a spot. Most want a week’s notice.\n2. Bring flyers, the sign-up sheet, a sign and a second person.\n3. Afterwards, write to everyone on the sheet and send them the link to join the hub.',
        docs: ['tabling', 'signup_sheet'],
      },
      {
        title: 'Hold your first event',
        minutes: 240,
        body: 'Hold something that people who have only seen your flyer can come to. The resources have a plan for a movie night, for a talk at the library and for a meetup in a café.\n\n1. Start it as a project of your community, so that others can take tasks.\n2. Put it on Luma, and invite the people near you from [People](/people).',
        docs: ['first_event', 'movie_night'],
      },
      {
        title: 'Report back',
        minutes: 10,
        body: 'Tell us how the flyering, the table and the event went. The Community engagement team reads every report and passes on to other communities what worked.',
        report: 'What did you do, how many people stopped or came, and what would you change?',
      },
      {
        title: 'Apply to become a local group',
        minutes: 15,
        body: `${LOCAL_GROUP} A community that meets regularly and has someone ready to lead it can apply.\n\nThe application is on your community’s page in [Teams](/teams).`,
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
    about:
      'Whoever has done this quest has done what the Lobbying team asks of new members, and can apply to it at the end.',
    time: '4–6 hours over a few weeks',
    team: 'lobbying',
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
        title: 'Meet',
        minutes: 60,
        body: '1. Go with one or two other constituents if you can. [People](/people) shows who lives near you.\n2. Say who you are and why you care, then make the ask from the meeting guide.\n3. Leave the handout, and ask who in the office handles AI policy.',
      },
      {
        title: 'Report back',
        minutes: 10,
        body: 'The Lobbying team logs every meeting and follows up with the office.',
        report: 'Who did you meet, what did they say, and what did they ask you for?',
      },
      {
        title: 'Apply to the Lobbying team',
        minutes: 10,
        body: 'The team helps volunteers get meetings and prepares them. The application is on [the Lobbying team’s page](/teams/lobbying).',
        action: { label: 'Open the Lobbying team', to: 'teams/lobbying' },
      },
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
    steps: [
      {
        title: 'Read the guide',
        minutes: 15,
        body: 'The guide has three letters that were printed and what they share: under 200 words, an answer to a story the paper ran, signed with a name and a town.',
        docs: ['letter_guide'],
      },
      {
        title: 'Pick a recent story',
        minutes: 15,
        body: '1. Look through the last two weeks of your local paper for anything on AI, jobs, data centers or tech.\n2. Pick one story to answer. Editors print letters that respond to their own coverage.',
      },
      {
        title: 'Write and send your letter',
        minutes: 60,
        body: '1. Write 150 to 200 words. Name the story you’re answering, and say why it worries you and what Congress should do.\n2. If you’d like an editor to read it first, post your draft in the Comms team’s channel.\n3. Send it through the paper’s letters form, with your name, town and phone number.',
      },
      {
        title: 'Report back',
        minutes: 5,
        body: 'Tell us where you sent it. If the paper prints it, add the link: we share printed letters on our accounts.',
        report: 'Which paper did you send it to, and has it been printed?',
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
  // One project each of the Lobbying team, the Community engagement team and the Greenville
  // group.
  {
    slug: 'meeting-prep-calls',
    name: 'Meeting prep calls',
    kind: 'collab',
    line: 'A call every other Thursday for volunteers who have a meeting with a congressional office coming up.',
    time: '1–2 hours a week',
    team: 'lobbying',
    creator: 'rob',
    join: 'open',
    listing: 'unlisted',
    tasks: [
      { title: 'Run this Thursday’s call', who: 'rob' },
      { title: 'Update the list of staffers who handle AI policy', who: 'darnell' },
      { title: 'Write up what offices asked our volunteers in October' },
    ],
    members: ['rob', 'darnell'],
    docs: ['meeting_guide'],
  },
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
      { title: 'Put up 30 posters downtown' },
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

/** The projects the hub recommends to everyone, in this order. */
export const RECOMMENDED: readonly ProjectSlug[] = [
  'start-organizing-locally',
  'talk-to-friends',
  'meet-your-representative',
]
