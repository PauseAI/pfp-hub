import { milesBetween } from '@/lib/zip'
import { PEOPLE, type Person, type PersonId } from './people'
import { PROJECTS, type Project, type ProjectSlug } from './projects'
import { TEAMS, type Role, type Team } from './teams'

export * from './people'
export * from './projects'
export * from './teams'

// The invented world (README, The world): the one place people, teams and projects come from.
// It has two moments. In the early one the first volunteer, Laura, has done nothing yet. In
// the later one she is some weeks in: she has started the Asheville community, which three
// others joined, is on trial in the Comms team and waits on the Lobbying team; and a second
// volunteer, Marcus, who lives 4 miles from that community, has just been accepted. A state
// is one of the two volunteers at one of the two moments, as `STATES` says; `viewOf` gives a
// page what that volunteer sees.

/** The one day it is in the prototype. */
export const TODAY = '2026-11-18'

/** The first volunteer: in the early moment she is in nothing but Get started. */
const FIRST: PersonId = 'laura'

/** What the volunteer has done in a project: a quest's steps, a collab's task. */
export type Part = {
  /** A quest: the steps marked done, counted from 0. */
  done?: readonly number[]
  /** A collab: the task that is theirs. */
  task?: string
}
type Parts = Partial<Record<ProjectSlug, Part>>

const JUST_ACCEPTED: Parts = { 'get-started': { done: [] } }

const SOME_WEEKS_IN: Parts = {
  'get-started': { done: [0, 2, 3] },
  'start-organizing-locally': { done: [0, 1] },
  'letter-to-the-editor': { done: [0] },
  newsletter: { task: 'Write the volunteer story for the December issue' },
  'movie-night': { task: 'Book a room' },
  'a-talk-for-churches-and-civic-clubs': {},
}

/**
 * The states, in the order of a volunteer's way in; `line` is what the site's root says of
 * each. `hub`: where the volunteer stands with the hub. `days`: since they were accepted.
 */
export const STATES = {
  new: {
    line: 'Has signed up on the website: the welcome email, then the application.',
    me: 'laura',
    hub: 'signed-up',
    late: false,
    days: 0,
    parts: {},
  },
  waiting: {
    line: 'Has applied.',
    me: 'laura',
    hub: 'applied',
    late: false,
    days: 0,
    parts: {},
  },
  accepted: {
    line: 'Just accepted. No local team within 50 miles.',
    me: 'laura',
    hub: 'accepted',
    late: false,
    days: 0,
    parts: JUST_ACCEPTED,
  },
  active: {
    line: 'Some weeks in: started a local community, on trial in the Comms team, waiting on the Lobbying team, Get started half done, a project of her own.',
    me: 'laura',
    hub: 'accepted',
    late: true,
    days: 19,
    parts: SOME_WEEKS_IN,
  },
  'month-end': {
    line: 'As active, at the end of the trial month.',
    me: 'laura',
    hub: 'accepted',
    late: true,
    days: 30,
    parts: SOME_WEEKS_IN,
  },
  'accepted-nearby': {
    line: 'A second volunteer, just accepted, with a local team 4 miles away.',
    me: 'marcus',
    hub: 'accepted',
    late: true,
    days: 0,
    parts: JUST_ACCEPTED,
  },
} as const satisfies Record<
  string,
  {
    line: string
    me: PersonId
    hub: 'signed-up' | 'applied' | 'accepted'
    late: boolean
    days: number
    parts: Parts
  }
>

export type StateId = keyof typeof STATES
export const STATE_IDS = Object.keys(STATES) as StateId[]

export function isState(value: string): value is StateId {
  return Object.hasOwn(STATES, value)
}

/** A hub trial lasts this many days. */
export const TRIAL_DAYS = 30

/** A local team counts as nearby within this many miles. */
export const NEARBY_MILES = 50

export type PersonView = Person & {
  /** From the volunteer; null for the volunteer themselves. */
  miles: number | null
}

export type TeamView = Omit<Team, 'people'> & {
  /** What the volunteer is in it; null if nothing. */
  role: Role | null
  /** A local team's miles from the volunteer. */
  miles: number | null
  lead: PersonView | null
  /** Its lead, members and trial members; whoever only applied is not among them. */
  people: { person: PersonView; role: Exclude<Role, 'applied'> }[]
}

export type ProjectView = Omit<Project, 'team' | 'creator' | 'members'> & {
  team: TeamView | null
  creator: PersonView | null
  members: PersonView[]
  /** What the volunteer has done in it; null if they are not in it. */
  part: Part | null
}

/** What one state's volunteer sees of the world: what a page is given. */
export type View = {
  state: StateId
  me: PersonView
  /** Where they stand with the hub; once `accepted`, it is open to them. */
  hub: 'signed-up' | 'applied' | 'accepted'
  /** Days since they were accepted, and whether their trial month is over. */
  days: number
  monthEnd: boolean
  /** Everyone else in the hub, nearest first. */
  people: PersonView[]
  teams: TeamView[]
  /** Every project they may see. */
  projects: ProjectView[]
}

const views = new Map<StateId, View>()

export function viewOf(state: StateId): View {
  let view = views.get(state)
  if (!view) views.set(state, (view = build(state)))
  return view
}

function build(state: StateId): View {
  const { me, hub, late, days, parts } = STATES[state]
  const exists = (thing: { late?: true }) => late || !thing.late
  // In the early moment the first volunteer is in no team and in no collab.
  const isIn = (id: PersonId) => late || id !== FIRST
  const home = PEOPLE.find((person) => person.id === me)!.zip

  const everyone = new Map<PersonId, PersonView>(
    (PEOPLE as readonly Person[])
      .filter(exists)
      .map((person) => [
        person.id as PersonId,
        { ...person, miles: person.id === me ? null : milesBetween(home, person.zip) },
      ]),
  )
  const person = (id: PersonId) => found(everyone.get(id), `person ${id}`)

  const teams = (TEAMS as readonly Team[]).filter(exists).map((team): TeamView => {
    const people = team.people.filter((entry) => isIn(entry.person))
    const lead = people.find((entry) => entry.role === 'lead')
    return {
      ...team,
      role: people.find((entry) => entry.person === me)?.role ?? null,
      miles: team.zip ? milesBetween(home, team.zip) : null,
      lead: lead ? person(lead.person) : null,
      people: people.flatMap((entry) =>
        entry.role === 'applied' ? [] : [{ person: person(entry.person), role: entry.role }],
      ),
    }
  })
  const team = (slug: string) =>
    found(
      teams.find((team) => team.slug === slug),
      `team ${slug}`,
    )

  const projects = (PROJECTS as readonly Project[])
    .filter(exists)
    .map((project): ProjectView => {
      const members = (project.members ?? []).filter(isIn)
      return {
        ...project,
        team: project.team ? team(project.team) : null,
        creator: project.creator ? person(project.creator) : null,
        members: members.map(person),
        part: (parts as Parts)[project.slug as ProjectSlug] ?? null,
      }
    })
    // One that waits to be listed: only for its creator and whoever they invited.
    .filter(
      (project) => project.listing !== 'waiting' || project.members.some(({ id }) => id === me),
    )
  for (const { name, startQuest } of teams) {
    if (startQuest)
      found(
        projects.find((project) => project.slug === startQuest),
        `the quest ${name} starts with`,
      )
  }

  return {
    state,
    me: person(me),
    hub,
    days,
    monthEnd: days >= TRIAL_DAYS,
    people: [...everyone.values()]
      .filter(({ id }) => id !== me)
      .sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity)),
    teams,
    projects,
  }
}

/** The world names something that this state has not: a mistake in the world, so the build fails. */
function found<T>(thing: T | undefined, what: string): T {
  if (thing === undefined) throw new Error(`The world has no ${what}`)
  return thing
}
