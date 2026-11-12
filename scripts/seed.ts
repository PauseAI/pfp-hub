// `npm run seed`: fills the local stack with made-up streams, local groups, vacancies and
// people, so that every state of every page can be looked at: sign in as one of the people it
// lists (`npm run sign-in-link -- <address>`). scripts/walkthrough.py does that in a browser.
//
// For the local stack only (all of it is invented; none of it may reach production): it
// refuses a database that is not on this machine, and it replaces every stream, group and
// vacancy of the one it is given, with their members and applications, and the announcement.
import './load-env'
import { prisma } from '@/data/prisma'
import type { GroupKind, Hours, MembershipStatus } from '@/generated/prisma/client'
import { hubToday } from '@/lib/days'
import { stateOfZip } from '@/lib/zip'

const DOMAIN = 'seed.example'

/** The hub's day `offset` days from today: a stream's days move with the day the seed runs. */
const day = (offset: number) => new Date(Date.parse(hubToday()) + offset * 86_400_000)

// Who to sign in as, and what their hub shows.
const PERSONAS = [
  ['new', 'Jordan Miller', 'has not answered the onboarding yet; lives near the Detroit group'],
  [
    'far',
    'Casey Brooks',
    'is in nothing but Getting started, with no local group nearby; nothing sent yet',
  ],
  [
    'applicant',
    'Alex Rivera',
    'waits on two streams (one closed), a local group and a vacancy; one rejection',
  ],
  [
    'member',
    'Morgan Lee',
    'is in a stream (1 of 4 steps done), one that has ended, and a local group; Getting started done',
  ],
  [
    'lead',
    'Dana Whitfield',
    'leads Town halls without being a member, three applications waiting; led one that has ended',
  ],
  [
    'admin',
    'Pat Morgan',
    'is an admin on Discord, without a ZIP code; sees the hidden Campus groups',
  ],
] as const

type Step = {
  title: string
  minutes?: number
  body?: string
  actionUrl?: string
  isEvent?: boolean
  day?: Date
}
type Group = {
  kind: GroupKind
  name: string
  slug: string
  lead?: string
  description?: string
  expectations?: string
  questions?: string
  instructions?: string
  resources?: string
  commitment?: string
  place?: string
  zip?: string
  meetingLine?: string
  lumaUrl?: string
  firstDay?: Date
  lastDay?: Date
  applyBy?: Date
  hidden?: boolean
  discordChannelId?: string
  steps?: Step[]
}

const localGroup = (
  name: string,
  slug: string,
  lead: string,
  zip: string,
  place: string,
  rhythm: string,
  meeting: string,
  description: string,
): Group => ({
  kind: 'local_group',
  name,
  slug,
  lead,
  zip,
  place,
  commitment: rhythm,
  meetingLine: meeting,
  lumaUrl: `https://lu.ma/pfp-${slug}`,
  description,
  expectations:
    'Tell us a little about yourself and which of our meetings you could make. Before your first meeting, I’ll invite you to a 15-minute video call to say hi.',
  resources:
    '- [Meeting notes](https://example.com/notes): what we decided, meeting by meeting\n- [Tabling kit](https://example.com/tabling): banner, flyers and the sign-up sheet',
})

const GROUPS: Group[] = [
  {
    kind: 'getting_started',
    name: 'Getting started',
    slug: 'getting-started',
    commitment: 'At your own pace',
    description:
      'Your first steps with People for a Pause. Short on time? Messaging your representatives takes two minutes.',
    resources:
      '- [Statement on Superintelligence](https://superintelligence-statement.org/): the call to ban superintelligence, signed by AI scientists and public figures from left and right\n- [If Anyone Builds It, Everyone Dies](https://ifanyonebuildsit.com/): the 2025 bestseller on why the race to superintelligence ends badly for everyone\n- [Statement on AI Risk](https://aistatement.com/): one sentence, signed in 2023 by hundreds of AI scientists and the heads of the big AI companies',
    steps: [
      {
        title: 'RSVP for the next onboarding call (8 pm ET)',
        minutes: 60,
        isEvent: true,
        day: day(4),
        actionUrl: 'https://luma.com/pfp',
        body: 'Every week we meet new volunteers on a video call. You introduce yourself and say why you care, we tell you what People for a Pause does, and we take one action together.\n\nPick a date on Luma and RSVP.',
      },
      {
        title: 'Message your representatives',
        minutes: 2,
        actionUrl: 'https://act.controlai.org/',
        body: '1. Open ControlAI’s tool and enter your address. It finds your representative and your two senators.\n2. It drafts the message for you. Add a sentence in your own words: personal messages count more.\n3. Sign and send. Their staff log your position and brief the lawmaker.',
      },
      {
        title: 'Learn why we want a pause',
        minutes: 15,
        body: '1. Read the [About page](https://peopleforapause.org/about/) of our website: who we are and what we stand for.\n2. Then read the [Statement on Superintelligence](https://superintelligence-statement.org/): AI scientists and public figures from left and right call for a ban on building superintelligence.',
      },
      {
        title: 'Invite two friends',
        minutes: 5,
        body: '1. Think of two people who’d care: a friend, a family member, a coworker.\n2. Send each of them a personal note with our signup link, https://peopleforapause.org/join. A personal note works far better than a post.',
      },
    ],
  },
  {
    kind: 'stream',
    name: 'Town halls',
    slug: 'town-halls',
    lead: 'lead',
    // Open, with an apply-by day before its first day.
    firstDay: day(7),
    lastDay: day(63),
    applyBy: day(5),
    // A made-up channel: Discord's links show with any DISCORD_* values (README, The look check).
    discordChannelId: '100000000000000001',
    commitment: 'About 4 hours a month',
    place: 'In person, near you',
    description:
      'Town halls, debates and candidate forums are where elected officials face their voters. One calm, clear question from a constituent gets their attention, and often an answer on the record.\n\nFrom November to January, members of Congress and the newly elected hold events back home before the new Congress starts. We want our question asked at as many of them as we can.',
    expectations:
      'Attend one of our [town hall workshops](https://lu.ma/pfp-townhall-workshop) first (online, 90 minutes): how to find a town hall, what to ask, and how to handle the answer. In your application, tell me which workshop you attended or will attend.',
    instructions:
      'Found a town hall? Start a thread in our channel with the date, the place and a link. Volunteers nearby can join you, and I help you prepare.\n\n**Never go alone to an event that feels unsafe**, and stay calm whatever the answer is.',
    resources:
      '- [Town hall guide](https://example.com/guide): everything from the workshop on six pages\n- [Workshop recording](https://example.com/recording): the full 90 minutes, if you want a refresher\n- [Question bank](https://example.com/questions): tested questions for House members, senators and candidates\n- [One-page handout for staff](https://example.com/handout): what we ask for and why, to leave with the office',
    steps: [
      {
        title: 'Find a town hall near you',
        minutes: 30,
        actionUrl: 'https://www.house.gov/representatives/find-your-representative',
        body: '1. Look up who represents you: your member of the House and your two senators.\n2. Check their websites, newsletters and social media for town halls, telephone town halls and community forums. Candidates and state legislators count too.\n3. Search local news and community Facebook groups for “town hall” and the name of your town.',
      },
      {
        title: 'Prepare your question',
        minutes: 20,
        body: '1. Pick a question from the question bank in the resources, or write your own.\n2. Keep it under 30 seconds: who you are, why you care, then the question.\n3. End with a yes-or-no ask, e.g. “Will you support an international treaty that bans the development of superintelligent AI?”',
      },
      {
        title: 'Go and ask',
        minutes: 90,
        body: '1. Arrive early and sit near the front, where you’re easier to call on.\n2. Raise your hand early, and keep your question short and calm.\n3. Afterwards, give the staff our one-page handout and ask who handles AI policy in the office.',
      },
      {
        title: 'Report back',
        minutes: 10,
        body: 'Post in your thread what you asked, what they answered and, if you have one, the video. We log every answer, follow up with the office and share the best moments.',
      },
    ],
  },
  {
    kind: 'stream',
    name: 'Op-eds and letters',
    slug: 'op-eds',
    lead: 'sam.okafor',
    commitment: 'A few hours, once',
    place: 'From home',
    description:
      'A letter to the editor (150–250 words) or an op-ed (600–750 words) in your local paper reaches thousands of people where you live, and congressional staff clip them for their boss.\n\nNo writing experience needed: watch the workshop recording, use the guide, and a volunteer editor gives you feedback before you submit.',
    expectations:
      'Tell me which paper you’d like to write for and your angle, in a sentence or two. Rough ideas are fine; we shape them together.',
    instructions: 'Post your draft in our channel. A volunteer editor replies within two days.',
    resources:
      '- [Writing guide](https://example.com/writing): letters and op-eds step by step, with a template for each\n- [Talking points](https://example.com/points): why superintelligence is dangerous, and why a treaty is the answer',
    steps: [
      // An event ahead: the stream's next event, on its card and page (the revamp's Spec 5).
      {
        title: 'Come to the writing workshop (7 pm ET)',
        minutes: 60,
        isEvent: true,
        day: day(10),
        actionUrl: 'https://lu.ma/pfp-writing-workshop',
      },
      { title: 'Write your draft and get feedback', minutes: 150 },
      { title: 'Submit it and tell us', minutes: 15 },
    ],
  },
  {
    // Closed: it has begun, and takes applications no more; one still waits.
    kind: 'stream',
    name: 'Calls to Congress',
    slug: 'calls-to-congress',
    lead: 'sam.okafor',
    firstDay: day(-1),
    lastDay: day(27),
    commitment: 'An hour a week, for four weeks',
    place: 'From home',
    description:
      'Every week for four weeks we call our representatives’ offices together, on a video call: a short script, one call each, then we talk about how it went.',
    steps: [
      // An event that has passed.
      { title: 'Join the first call (8 pm ET)', minutes: 60, isEvent: true, day: day(-1) },
      { title: 'Make your four calls', minutes: 40 },
    ],
  },
  {
    // Over: off the main page, among the past activities of its lead and its member.
    kind: 'stream',
    name: 'Summer town halls',
    slug: 'summer-town-halls',
    lead: 'lead',
    firstDay: day(-120),
    lastDay: day(-30),
    applyBy: day(-125),
    discordChannelId: '100000000000000002',
    commitment: 'About 4 hours a month',
    place: 'In person, near you',
    description:
      'In the August recess, members of Congress held town halls back home. We asked our question at as many of them as we could.',
    instructions: 'Post in our channel which town hall you went to, and what they answered.',
    steps: [
      { title: 'Find a town hall near you', minutes: 15 },
      { title: 'Ask your question', minutes: 90 },
      { title: 'Report back', minutes: 10 },
    ],
  },
  {
    kind: 'open_stream',
    name: 'Social media',
    slug: 'social-media',
    commitment: '10 minutes a week',
    place: 'Online',
    description: 'Share one post of ours a week, with a line of your own.',
    resources: '- [This week’s posts](https://example.com/posts)',
    steps: [
      { title: 'Follow us', minutes: 2 },
      { title: 'Share this week’s post', minutes: 5 },
    ],
  },
  localGroup(
    'Detroit area',
    'detroit-area',
    'maya.johnson',
    '48067',
    'Royal Oak, MI',
    'Every other Thursday, 7 pm',
    'Thu Nov 12, 7 pm · Royal Oak Public Library',
    'We’re neighbors from Detroit, Dearborn, Royal Oak and Troy who want our representatives to back an international treaty that bans superintelligence.\n\nWe meet every other Thursday at 7 pm, alternating between the Royal Oak Public Library and Zoom, and we run one public event a month.',
  ),
  localGroup(
    'Chicago',
    'chicago',
    'elena.novak',
    '60605',
    'Chicago, IL',
    'Every other Tuesday, 6:30 pm',
    'Tue Nov 10, 6:30 pm · Harold Washington Library',
    'We’re students, nurses, teachers and retirees from the city and the suburbs. We meet at the Harold Washington Library downtown, and we table at a street fair or on a campus once a month.',
  ),
  localGroup(
    'Nashville',
    'nashville',
    'ruth.coleman',
    '37203',
    'Nashville, TN',
    'Second Monday of the month, 7 pm',
    'Mon Nov 9, 7 pm · Nashville Public Library',
    'We’re parents, church members and a few software engineers from Nashville, Franklin and Murfreesboro. Nobody should build a technology that could end us all, and we want Washington to say so.',
  ),
  localGroup(
    'Austin',
    'austin',
    'daniel.salazar',
    '78701',
    'Austin, TX',
    'Every other Wednesday, 7 pm',
    'Wed Nov 11, 7 pm · Austin Central Library',
    'We’re tech workers, students and parents from Austin and Round Rock. Many of us work in tech, and that’s why we worry about where the race to superintelligence is going.',
  ),
  {
    kind: 'stream',
    name: 'Campus groups',
    slug: 'campus-groups',
    lead: 'sam.okafor',
    hidden: true,
    commitment: '2–3 hours a week, for a semester',
    place: 'On your campus',
    description:
      'Start a People for a Pause group at your college: a table at the fair, a talk, a petition.',
  },
  {
    kind: 'vacancy',
    name: 'Start a local group',
    slug: 'start-a-local-group',
    commitment: '5–10 hours a week, for at least six months',
    place: 'In person, where you live',
    description:
      '**Leading a local group is a huge amount of work:** expect 5–10 hours a week for at least six months. You recruit members, run the meetings and a public event every month, and meet with your representatives’ offices.\n\nYou won’t do it alone: group leads get support from our organizing director, regular calls with the other leads, resources and media support. We interview every applicant.\n\nMost groups start with three to five people: friends, coworkers or neighbors. In your application, tell us where your group would be and who you could start with.',
    // What its apply page asks, as on production (the item "implement Simon's third round of
    // hub feedback"): a question to a line.
    questions: [
      'Where would your group be based? (city, town or campus)',
      'Why do you want to lead a local group?',
      'What have you organized or led before? Events, campaigns, clubs, teams at work: anything counts.',
      'Do you know anyone nearby who might start the group with you?',
      'Leading a group takes 5–10 hours a week for at least six months. Can you commit to that? Tell us about anything that might get in the way.',
      'A link to a public profile of yours, like LinkedIn or social media (optional)',
    ].join('\n'),
  },
  {
    kind: 'vacancy',
    name: 'Media outreach',
    slug: 'media-outreach',
    commitment: '10+ hours a week',
    place: 'From home',
    description:
      'Pitch stories to journalists, write press releases for our events, and prepare our volunteers for interviews. You keep the list of reporters who cover AI, nationally and near our local groups.\n\nA good fit if you’ve worked in journalism, PR or communications.',
  },
]

type Seeded = {
  name: string
  zip?: string
  about?: string
  whyAiRisk?: string
  wantedWork?: string
  hours?: Hours
  isAdmin?: boolean
  discordUserId?: string
  discordName?: string
}

// Everybody: the personas and the people around them, by the first part of their address.
const PEOPLE: Record<string, Seeded> = {
  new: { name: 'Jordan Miller', zip: '48104' },
  far: {
    name: 'Casey Brooks',
    zip: '99501',
    about:
      'I fish for a living out of Anchorage. I’d rather not hand the future to a machine nobody understands.',
    hours: 'under_1',
  },
  applicant: {
    name: 'Alex Rivera',
    zip: '48124',
    about:
      'Pharmacist and parent in Dearborn. I want our representatives to take this seriously before it’s too late.',
    whyAiRisk:
      'My daughter is twelve. I don’t want her future decided by a few companies racing each other.',
    wantedWork: 'Talking to my representatives. Maybe local organizing in Dearborn later.',
    hours: 'from_2_to_5',
  },
  member: {
    name: 'Morgan Lee',
    zip: '48104',
    about:
      'I’m a high school teacher in Ann Arbor. My students will grow up with whatever AI companies build next, and nobody asked them.\n\nI organized a neighborhood association for five years.',
    hours: 'from_2_to_5',
  },
  lead: {
    name: 'Dana Whitfield',
    zip: '17101',
    about:
      'I spent eight years on the staff of a state senator, so I’ve sat on the other side of a lot of town halls. One good question from a constituent changes what a politician says next.',
    hours: 'from_5_to_10',
  },
  admin: {
    name: 'Pat Morgan',
    about: 'Organizing director at People for a Pause.',
    hours: 'over_10',
    isAdmin: true,
    // A made-up account: the pages that follow from a connected one show without Discord.
    discordUserId: '200000000000000001',
    discordName: 'pat_morgan',
  },
  'sam.okafor': {
    name: 'Sam Okafor',
    zip: '27601',
    about:
      'High school English teacher and freelance writer. I read every draft and reply within two days.',
    hours: 'from_5_to_10',
  },
  'maya.johnson': {
    name: 'Maya Johnson',
    zip: '48067',
    about:
      'Physical therapist and mom of two. I started the Detroit area group in spring 2026 with three friends from church; now we’re nine.',
    hours: 'from_5_to_10',
  },
  'elena.novak': {
    name: 'Elena Novak',
    zip: '60605',
    about: 'ICU nurse on the North Side.',
    hours: 'from_5_to_10',
  },
  'ruth.coleman': {
    name: 'Ruth Coleman',
    zip: '37064',
    about: 'Retired high school principal and grandmother of five.',
    hours: 'from_5_to_10',
  },
  'daniel.salazar': {
    name: 'Daniel Salazar',
    zip: '78664',
    about: 'Software engineer at a chip company.',
    hours: 'from_5_to_10',
  },
  'chris.patel': {
    name: 'Chris Patel',
    zip: '48073',
    about: 'Engineer in Royal Oak.',
    whyAiRisk:
      'I write software for a living, and I know how little anyone understands these models.',
    hours: 'from_1_to_2',
  },
  'priya.raman': {
    name: 'Priya Raman',
    zip: '48084',
    about: 'Graduate student in Troy.',
    hours: 'from_2_to_5',
  },
  'dave.kowalski': {
    name: 'Dave Kowalski',
    zip: '48126',
    about: 'Retired autoworker from Dearborn.',
    hours: 'from_2_to_5',
  },
  'nadia.haddad': {
    name: 'Nadia Haddad',
    zip: '48126',
    about: 'Pharmacist and mom.',
    hours: 'from_2_to_5',
  },
  'greg.wilson': {
    name: 'Greg Wilson',
    zip: '43604',
    about: 'Retired engineer and Air Force veteran.',
    hours: 'from_5_to_10',
  },
  'maria.gonzalez': {
    name: 'Maria Gonzalez',
    zip: '85201',
    about: 'Retired middle school teacher and grandmother of four.',
    hours: 'from_2_to_5',
  },
  'kevin.doyle': {
    name: 'Kevin Doyle',
    zip: '43215',
    about: 'Union steward at a warehouse.',
    hours: 'from_1_to_2',
  },
}

// Who has done how many steps of Getting started, which everyone is in without a membership.
const GETTING_STARTED: [string, number][] = [
  ['member', 4],
  ['applicant', 1],
]

// Who stands where: [person, group, status, what they wrote, how many steps they have done].
const MEMBERSHIPS: [string, string, MembershipStatus, string?, number?][] = [
  ['member', 'town-halls', 'member', 'I attended the workshop on Nov 7.', 1],
  ['member', 'summer-town-halls', 'member', 'I live near three of the town halls.', 2],
  ['member', 'detroit-area', 'member', 'I can make most Thursday meetings.'],
  ['applicant', 'town-halls', 'pending', 'I’m signed up for the workshop on Nov 10.'],
  ['applicant', 'calls-to-congress', 'pending', 'I can call on Tuesday evenings.'],
  [
    'applicant',
    'detroit-area',
    'pending',
    'I live in Dearborn and can make most Thursday meetings.',
  ],
  ['applicant', 'media-outreach', 'pending', 'Ten years as a reporter, now in PR.'],
  ['applicant', 'op-eds', 'rejected', 'I want to write about robots taking our jobs.'],
  [
    'maria.gonzalez',
    'town-halls',
    'pending',
    'My congressman holds a town hall in Mesa on Nov 14.',
  ],
  ['kevin.doyle', 'town-halls', 'pending', 'I work nights, so I can’t make either workshop.'],
  ['nadia.haddad', 'detroit-area', 'pending', 'I’d love to help with the community evening.'],
  ['greg.wilson', 'detroit-area', 'pending', 'Could I join on Zoom only?'],
  ['maya.johnson', 'detroit-area', 'member'],
  ['chris.patel', 'detroit-area', 'member'],
  ['priya.raman', 'detroit-area', 'member'],
  ['dave.kowalski', 'detroit-area', 'member'],
  ['sam.okafor', 'op-eds', 'member'],
  ['sam.okafor', 'calls-to-congress', 'member'],
  ['sam.okafor', 'campus-groups', 'member'],
  ['elena.novak', 'chicago', 'member'],
  ['ruth.coleman', 'nashville', 'member'],
  ['daniel.salazar', 'austin', 'member'],
]

async function main() {
  const { hostname } = new URL(process.env.DATABASE_URL ?? '')
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(`The seed is for the local stack only, not for the database at ${hostname}.`)
  }

  await prisma.group.deleteMany()
  // The announcement bar, in every screenshot: a week from today.
  const lastDay = new Date(Date.now() + 7 * 86_400_000)
  const announcement = {
    text: 'March for an AI Treaty, Saturday: DC, New York, San Francisco. Sign up on Luma',
    url: 'https://luma.com/pfp',
    lastDay,
  }
  await prisma.announcement.upsert({
    where: { id: 1 },
    create: { id: 1, ...announcement },
    update: announcement,
  })
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } })

  const people: Record<string, string> = {}
  for (const [key, { zip, ...person }] of Object.entries(PEOPLE)) {
    const { id } = await prisma.user.create({
      data: {
        ...person,
        email: `${key}@${DOMAIN}`,
        emailVerified: true,
        zip,
        state: zip ? stateOfZip(zip) : null,
        source: 'seed',
      },
    })
    people[key] = id
  }

  const groups: Record<string, string[]> = {}
  const leads: Record<string, string | null> = {}
  for (const { lead, steps = [], ...group } of GROUPS) {
    const created = await prisma.group.create({
      data: {
        ...group,
        leadId: lead ? people[lead] : null,
        steps: { create: steps.map((step, index) => ({ ...step, position: index + 1 })) },
      },
      select: { id: true, steps: { orderBy: { position: 'asc' }, select: { id: true } } },
    })
    groups[group.slug] = [created.id, ...created.steps.map((step) => step.id)]
    leads[group.slug] = lead ? people[lead] : null
  }

  for (const [person, group, status, applicationText, stepsDone = 0] of MEMBERSHIPS) {
    const [groupId, ...stepIds] = groups[group]
    // Decided by the group's lead (an admin where it has none), a day ago.
    const decided =
      status === 'pending' || leads[group] === people[person]
        ? {}
        : {
            decidedAt: new Date(Date.now() - 86_400_000),
            decidedById: leads[group] ?? people.admin,
          }
    await prisma.membership.create({
      data: { userId: people[person], groupId, status, applicationText, ...decided },
    })
    await prisma.stepProgress.createMany({
      data: stepIds.slice(0, stepsDone).map((stepId) => ({ userId: people[person], stepId })),
    })
  }

  const [, ...gettingStarted] = groups['getting-started']
  for (const [person, stepsDone] of GETTING_STARTED) {
    await prisma.stepProgress.createMany({
      data: gettingStarted
        .slice(0, stepsDone)
        .map((stepId) => ({ userId: people[person], stepId })),
    })
  }

  console.log(`Seeded ${GROUPS.length} groups and ${Object.keys(PEOPLE).length} people.\n`)
  console.log('Sign in as one of them with `npm run sign-in-link -- <address>`:')
  for (const [key, name, shows] of PERSONAS) {
    console.log(`  ${`${key}@${DOMAIN}`.padEnd(24)} ${name} ${shows}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
