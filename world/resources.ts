// The invented resources: Google Docs that a step, a project or a team links. None exists, and
// a link to one opens nothing (components/mock.tsx).

export const DOCS = {
  local_organizing: 'Local organizing: your first weeks',
  flyering: 'Flyering: where to stand and what to say',
  tabling: 'Running a table',
  signup_sheet: 'Sign-up sheet to print',
  first_event: 'Three first events and how to run them',
  movie_night: 'Movie night: films, licenses, a plan for the evening',
  news_stories: 'AI risk news, November',
  conversation_guide: 'Bringing up AI risk with people you know',
  meeting_guide: 'Meeting your representative',
  meeting_request: 'Meeting request to copy',
  handout: 'One-page handout for lawmakers',
  posting_guide: 'How we post',
  press_list: 'Reporters we have talked to',
  newsletter_plan: 'Newsletter: plan for the next three issues',
  blog_style: 'Blog posts: what we publish',
  comms_handbook: 'Comms team: who does what, and who signs off',
  asheville_notes: 'People for a Pause Asheville: meeting notes',
  print_shops: 'Print shops and prices',
} as const

export type DocId = keyof typeof DOCS

/** The Resources page: the Google Docs for everyone, in its groups. */
export const RESOURCE_GROUPS = [
  {
    name: 'Local organizing',
    docs: ['local_organizing', 'flyering', 'tabling', 'first_event', 'movie_night'],
  },
  { name: 'Lobbying', docs: ['meeting_guide', 'meeting_request', 'handout'] },
  { name: 'Talking about AI risk', docs: ['conversation_guide', 'news_stories'] },
] as const satisfies readonly { name: string; docs: readonly DocId[] }[]

/** And its tools. */
export const TOOLS = [
  {
    slug: 'flyer-creator',
    name: 'Flyer creator',
    line: 'Our flyer with your event’s date and place on it, to print.',
  },
] as const
