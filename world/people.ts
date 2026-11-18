// The invented people (README, The world). None of them exists: names, towns, texts and
// Discord names are made up; the towns and their ZIP codes are real, so that miles are.

/** The application's choice of hours a week, in its order. */
export const HOURS = {
  from_1_to_2: '1–2 hours',
  from_2_to_5: '2–5 hours',
  from_5_to_10: '5–10 hours',
  over_10: 'Over 10 hours',
} as const
export type Hours = keyof typeof HOURS

/** What someone would like to help with: picked in the application, changed on the profile, shown on People. */
export const TAGS = {
  local_group: 'Starting or joining a local group',
  flyering: 'Flyering and tabling',
  events: 'Organizing events',
  lawmakers: 'Meeting lawmakers',
  writing: 'Writing',
  social_media: 'Social media',
  media: 'Media outreach',
  design: 'Graphic design',
  video: 'Video',
  volunteers: 'Supporting volunteers',
} as const
export type Tag = keyof typeof TAGS

/** Where someone stands in the hub, as the pages name it beside their name. */
export const STANDINGS = { trial: 'Trial member', member: 'Member' } as const

export type Person = {
  id: string
  name: string
  /** Town and state, as the pages name where someone lives. */
  town: string
  zip: string
  hours: Hours
  interests: readonly Tag[]
  discord: string
  /** In the hub: everyone starts with a month as a trial member. */
  standing: keyof typeof STANDINGS
  /** "Tell us about yourself" and "Why do you care about AI risk?", as they answered. */
  about: string
  why: string
  /** "What experience do you have with this?", as they answered. */
  experience: string
  /** Days since they were last active in the hub. */
  active: number
  /** In the hub only from the later states on (world/index.ts). */
  late?: true
}

export const PEOPLE = [
  {
    id: 'laura',
    name: 'Laura Whitfield',
    town: 'Asheville, NC',
    zip: '28804',
    hours: 'from_5_to_10',
    interests: ['local_group', 'events', 'writing', 'lawmakers'],
    discord: 'laura.whitfield',
    standing: 'trial',
    about: 'I teach high school biology in Asheville and coach the debate team. Two kids, one dog.',
    why: 'My students ask me what jobs will be left for them and I don’t have an answer. The people building this say themselves that it could go very badly, and they keep going.',
    experience: 'I’ve run school fundraisers and coached debate for nine years. Nothing political.',
    active: 0,
  },
  {
    id: 'marcus',
    name: 'Marcus Ellery',
    town: 'Asheville, NC',
    zip: '28806',
    hours: 'from_2_to_5',
    interests: ['flyering', 'local_group'],
    discord: 'marcus_ellery',
    standing: 'trial',
    about: 'Electrician, 14 years in the trade. Moved to West Asheville in 2021.',
    why: 'I read the statement the AI scientists signed about extinction and couldn’t stop thinking about it.',
    experience: 'None. I’ve never done anything like this.',
    active: 0,
    late: true,
  },
  {
    id: 'hannah',
    name: 'Hannah Brandt',
    town: 'Weaverville, NC',
    zip: '28787',
    hours: 'from_1_to_2',
    interests: ['local_group', 'events', 'volunteers'],
    discord: 'hannahb_wnc',
    standing: 'trial',
    about: 'Retired nurse. I’ve run the volunteer schedule for my church’s food pantry for years.',
    why: 'My grandkids.',
    experience: 'Years of scheduling volunteers at the food pantry.',
    active: 2,
  },
  {
    id: 'curtis',
    name: 'Curtis Odom',
    town: 'Black Mountain, NC',
    zip: '28711',
    hours: 'from_2_to_5',
    interests: ['flyering', 'lawmakers'],
    discord: 'curtis.odom',
    standing: 'member',
    about: 'I own a small HVAC business and served eight years in the Army.',
    why: 'Nobody voted for this. A few companies shouldn’t get to decide it for everybody else.',
    experience: 'I’ve called my congressman’s office a few times. That’s about it.',
    active: 1,
  },
  {
    id: 'priya',
    name: 'Priya Raman',
    town: 'Hendersonville, NC',
    zip: '28792',
    hours: 'from_2_to_5',
    interests: ['design', 'social_media', 'local_group'],
    discord: 'priya_r',
    standing: 'member',
    about:
      'Freelance designer, mostly packaging and print. This is the first time I’ve volunteered for anything political.',
    why: 'I use these tools at work every day and see how fast they get better.',
    experience: 'Posters and packaging for clients. I ran a studio’s Instagram for a year.',
    active: 3,
  },
  {
    id: 'walt',
    name: 'Walt Hensley',
    town: 'Greenville, SC',
    zip: '29609',
    hours: 'from_5_to_10',
    interests: ['events', 'lawmakers', 'volunteers'],
    discord: 'walt_hensley',
    standing: 'member',
    about: 'Retired machinist. The Greenville group’s monthly meeting is at my house.',
    why: 'I spent my working life around automation. This is a different thing, and Washington isn’t paying attention.',
    experience:
      'Union steward for twelve years, and I’ve run the group’s market table since spring.',
    active: 0,
  },
  {
    id: 'tasha',
    name: 'Tasha Greene',
    town: 'Greer, SC',
    zip: '29650',
    hours: 'from_2_to_5',
    interests: ['flyering', 'volunteers'],
    discord: 'tasha.g',
    standing: 'member',
    about:
      'Paralegal and mom of three. I keep the Greenville group’s sign-up sheets and send its emails.',
    why: 'I want my kids to grow up in a world where people are still in charge.',
    experience: 'I organized a school board petition in 2023.',
    active: 5,
  },
  {
    id: 'diane',
    name: 'Diane Kowalski',
    town: 'Columbus, OH',
    zip: '43215',
    hours: 'over_10',
    interests: ['writing', 'media', 'social_media'],
    discord: 'dianekowalski',
    standing: 'member',
    about: 'Twenty years in newspapers, the last ten as an editor.',
    why: 'I watched tech hollow out my own industry while nobody stopped to think. This time far more is at stake than newspapers.',
    experience:
      'Twenty years of writing and editing, and I know how a newsroom decides what to cover.',
    active: 0,
  },
  {
    id: 'rob',
    name: 'Rob Mancini',
    town: 'Alexandria, VA',
    zip: '22314',
    hours: 'over_10',
    interests: ['lawmakers', 'events'],
    discord: 'rob.mancini',
    standing: 'member',
    about: 'Former Hill staffer, now a consultant.',
    why: 'I’ve sat on the other side of these meetings. An office that hears from ten constituents on one issue in a month starts to pay attention.',
    experience: 'Six years on a House member’s staff, two of them taking constituent meetings.',
    active: 9,
  },
  {
    id: 'alicia',
    name: 'Alicia Moreno',
    town: 'Tempe, AZ',
    zip: '85281',
    hours: 'from_5_to_10',
    interests: ['volunteers', 'events'],
    discord: 'alicia_moreno',
    standing: 'member',
    about: 'I manage volunteers at a food bank for a living and do the same here in the evenings.',
    why: 'My brother works in AI. What he tells me over dinner is why I’m here.',
    experience: 'Managing volunteers is my day job.',
    active: 1,
  },
  {
    id: 'caleb',
    name: 'Caleb Pike',
    town: 'Knoxville, TN',
    zip: '37902',
    hours: 'from_2_to_5',
    interests: ['writing', 'video', 'social_media'],
    discord: 'calebpike',
    standing: 'member',
    about: 'Journalism grad student. I write, and I cut short videos.',
    why: 'The researchers keep saying they’re worried, and almost nobody I know has heard them say it.',
    experience:
      'The student paper, a year at a local TV station, and a YouTube channel nobody watches.',
    active: 4,
  },
  {
    id: 'mei',
    name: 'Mei Zhao',
    town: 'Boise, ID',
    zip: '83702',
    hours: 'from_2_to_5',
    interests: ['design', 'flyering'],
    discord: 'mei.zhao',
    standing: 'member',
    about: 'Screen printer with my own shop. I made the first batch of stickers for our community.',
    why: 'A customer ordered shirts about AI risk last spring. I read up on it so I’d know what I was printing.',
    experience: 'I print for a living. I’ve never organized anything.',
    active: 6,
  },
  {
    id: 'emily',
    name: 'Emily Rourke',
    town: 'Boise, ID',
    zip: '83706',
    hours: 'from_1_to_2',
    interests: ['local_group', 'flyering'],
    discord: 'emily.rourke',
    standing: 'trial',
    about: 'Stay-at-home mom, used to teach middle school.',
    why: 'I heard a talk about it at my library and signed up that night.',
    experience: 'The PTA, and ten years in a classroom.',
    active: 12,
  },
  {
    id: 'greg',
    name: 'Greg Sandoval',
    town: 'Madison, WI',
    zip: '53703',
    hours: 'from_5_to_10',
    interests: ['local_group', 'events', 'lawmakers'],
    discord: 'greg_sandoval',
    standing: 'member',
    about: 'Software developer. The Madison group started in my living room.',
    why: 'I work with these models. I don’t think anyone knows how to control what comes after them, the people building it included.',
    experience: 'I started the Madison group and have led it for a year.',
    active: 2,
  },
  {
    id: 'ruth',
    name: 'Ruth Lindqvist',
    town: 'Sun Prairie, WI',
    zip: '53590',
    hours: 'from_1_to_2',
    interests: ['events', 'volunteers'],
    discord: 'ruth.lindqvist',
    standing: 'member',
    about: 'Librarian. I keep the Madison group’s calendar and bring the coffee.',
    why: 'Patrons ask me about AI every week now, and most of what they’ve heard is advertising.',
    experience: 'I run the library’s event calendar.',
    active: 16,
  },
  {
    id: 'darnell',
    name: 'Darnell Whitaker',
    town: 'Charlotte, NC',
    zip: '28202',
    hours: 'from_2_to_5',
    interests: ['lawmakers', 'events'],
    discord: 'pastor.darnell',
    standing: 'member',
    about: 'Pastor of a small church. I’ve met with my congressman’s staff twice about AI.',
    why: 'We are stewards of what we’re given. Building something we can’t control is not stewardship.',
    experience:
      'Two meetings with my congressman’s staff, and thirty years of getting people to show up on Sunday.',
    active: 3,
  },
  {
    id: 'nadia',
    name: 'Nadia Haddad',
    town: 'Johnson City, TN',
    zip: '37601',
    hours: 'from_2_to_5',
    interests: ['volunteers', 'events'],
    discord: 'nadia_h',
    standing: 'trial',
    about: 'ER nurse on nights, so I’m mostly online at odd hours.',
    why: 'I’ve read enough to be worried and not enough to explain it well. I’d like to get better at that.',
    experience: 'None yet.',
    active: 0,
  },
] as const satisfies readonly Person[]

export type PersonId = (typeof PEOPLE)[number]['id']
