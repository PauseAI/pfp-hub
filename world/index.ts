import { milesBetween } from '@/lib/zip'
import { PEOPLE, type Person, type PersonId } from './people'
import type { DocId } from './resources'
import { PROJECTS, type Project, type QuestSlug, type Step } from './projects'
import { isLocal, TEAMS, type Role, type Team } from './teams'

export * from './people'
export * from './projects'
export * from './resources'
export * from './teams'

// The invented world (README, The world): the one place people, teams and projects come from.
// It has two moments. In the early one the first volunteer, Laura, has done nothing yet. In
// the later one she is some weeks in: she has started the Asheville community, which three
// others joined, is on trial in the Comms team and waits on the Community engagement team; and a second
// volunteer, Marcus, who lives 4 miles from that community, has just been accepted. A state
// is one of the two volunteers at one of the two moments, as `STATES` says; `viewOf` gives a
// page what that volunteer sees.

/** The one day it is in the prototype. */
export const TODAY = '2026-11-18'

/** The first volunteer: in the early moment she is in nothing but Get started. */
const FIRST: PersonId = 'laura'

/**
 * The quests a volunteer is in, each with the steps they have marked done, counted from 0.
 * Which collabs they are in, and which tasks are theirs, the collabs say (world/projects.ts).
 */
type Quests = Partial<Record<QuestSlug, readonly number[]>>

const JUST_ACCEPTED: Quests = { 'get-started': [] }

const SOME_WEEKS_IN: Quests = {
  'get-started': [0, 2, 3],
  'local-organizing': [0, 1],
  'meet-your-representative': [0, 1],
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
    quests: {},
  },
  waiting: {
    line: 'Has applied.',
    me: 'laura',
    hub: 'applied',
    late: false,
    days: 0,
    quests: {},
  },
  accepted: {
    line: 'Just accepted. No local team within 50 miles.',
    me: 'laura',
    hub: 'accepted',
    late: false,
    days: 0,
    quests: JUST_ACCEPTED,
  },
  active: {
    line: 'Some weeks in: started a local community, on trial in the Comms team, waiting on the Community engagement team, Get started half done, a project of her own.',
    me: 'laura',
    hub: 'accepted',
    late: true,
    days: 19,
    quests: SOME_WEEKS_IN,
  },
  'month-end': {
    line: 'As active, at the end of the trial month.',
    me: 'laura',
    hub: 'accepted',
    late: true,
    days: 30,
    quests: SOME_WEEKS_IN,
  },
  'accepted-nearby': {
    line: 'A second volunteer, just accepted, with a local team 4 miles away.',
    me: 'marcus',
    hub: 'accepted',
    late: true,
    days: 0,
    quests: JUST_ACCEPTED,
  },
} as const satisfies Record<
  string,
  {
    line: string
    me: PersonId
    hub: 'signed-up' | 'applied' | 'accepted'
    late: boolean
    days: number
    quests: Quests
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

export type PersonView = Omit<Person, 'discord'> & {
  /** Their Discord name; null until they have joined our Discord (Get started's first step). */
  discord: string | null
  /** From the volunteer; null for the volunteer themselves. */
  miles: number | null
}

export type TeamView = Omit<Team, 'people'> & {
  /** What the volunteer is in it; null if nothing. */
  role: Role | null
  /** Whether they are in it: its lead, a team member or a trial team member. An application that waits is not. */
  joined: boolean
  /** A local team's miles from the volunteer. */
  miles: number | null
  lead: PersonView | null
  /** Its lead, team members and trial team members; whoever only applied is not among them. */
  people: { person: PersonView; role: Exclude<Role, 'applied'> }[]
}

export type TaskView = {
  title: string
  who: PersonView | null
  /** Whether it is the volunteer's own. */
  mine: boolean
  done: boolean
}

export type ProjectView = Omit<
  Project,
  'team' | 'creator' | 'steps' | 'tasks' | 'members' | 'docs'
> & {
  team: TeamView | null
  creator: PersonView | null
  /** A quest's steps; none for a collab. */
  steps: readonly Step[]
  /** A collab's tasks, members and Google Docs; none for a quest. */
  tasks: TaskView[]
  members: PersonView[]
  docs: readonly DocId[]
  /**
   * Whether the volunteer is in it: in a quest of theirs, among a collab's members, or in a
   * local community and so in the quest that comes with one.
   */
  joined: boolean
  /** A quest they are in: the steps they have marked done, counted from 0. */
  done: readonly number[]
  /** And their next step: the first that is not done; null once all are, and for a collab. */
  next: number | null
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
  /** Every project they may see, the past ones (`ended`) too. */
  projects: ProjectView[]
}

const views = new Map<StateId, View>()

export function viewOf(state: StateId): View {
  let view = views.get(state)
  if (!view) views.set(state, (view = build(state)))
  return view
}

function build(state: StateId): View {
  const { me, hub, late, days } = STATES[state]
  const quests: Quests = STATES[state].quests
  const exists = (thing: { late?: true }) => late || !thing.late
  // In the early moment the first volunteer is in no team and in no collab.
  const isIn = (id: PersonId) => late || id !== FIRST
  const home = PEOPLE.find((person) => person.id === me)!.zip
  // Of the two volunteers the states say whether they have joined our Discord at this moment:
  // Get started's first step. Everyone else has.
  const onDiscord = (id: string) =>
    Object.values(STATES)
      .filter((state) => state.me === id && state.late === late)
      .every((state) => (state.quests as Quests)['get-started']?.includes(0))

  const everyone = new Map<PersonId, PersonView>(
    (PEOPLE as readonly Person[]).filter(exists).map((person) => [
      person.id as PersonId,
      {
        ...person,
        discord: onDiscord(person.id) ? person.discord : null,
        miles: person.id === me ? null : milesBetween(home, person.zip),
      },
    ]),
  )
  const person = (id: PersonId) => found(everyone.get(id), `person ${id}`)

  const teams = (TEAMS as readonly Team[]).filter(exists).map((team): TeamView => {
    const people = team.people.filter((entry) => isIn(entry.person))
    const lead = people.find((entry) => entry.role === 'lead')
    const role = people.find((entry) => entry.person === me)?.role ?? null
    return {
      ...team,
      role,
      joined: role !== null && role !== 'applied',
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

  const inCommunity = teams.some((team) => team.kind === 'community' && team.joined)
  const projects = (PROJECTS as readonly Project[])
    .filter(exists)
    .map((project): ProjectView => {
      const members = (project.members ?? []).filter(isIn)
      const steps: readonly Step[] = project.steps ?? []
      const done = quests[project.slug as QuestSlug]
      const next = done ? steps.findIndex((_, index) => !done.includes(index)) : -1
      return {
        ...project,
        team: project.team ? team(project.team) : null,
        creator: project.creator ? person(project.creator) : null,
        steps,
        // A task of someone who is not in the project yet is still open.
        tasks: (project.tasks ?? []).map(({ title, who, done = false }) => ({
          title,
          who: who && isIn(who) ? person(who) : null,
          mine: who === me && isIn(me),
          done,
        })),
        members: members.map(person),
        docs: project.docs ?? [],
        joined: project.enrolls ? inCommunity : done !== undefined || members.includes(me),
        done: done ?? [],
        next: next < 0 ? null : next,
      }
    })
    // One that waits to be listed: only for its creator and whoever they invited. One that
    // comes with a community: only for whoever is in one.
    .filter((project) => (project.listing !== 'waiting' && !project.enrolls) || project.joined)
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

/** The local teams, communities and groups, nearest first. */
export function localTeams(view: View): TeamView[] {
  return view.teams.filter(isLocal).sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity))
}

/** Whether the volunteer is in one of them. */
export function inLocalTeam(view: View): boolean {
  return localTeams(view).some((team) => team.joined)
}

/** Those within `NEARBY_MILES` that the volunteer is not in and has not applied to. */
export function nearbyTeams(view: View): TeamView[] {
  return localTeams(view).filter(
    (team) => team.role === null && team.miles !== null && team.miles <= NEARBY_MILES,
  )
}

/**
 * Where a click's result shows (Spec 6): the state at hand if `shows` holds in it, else the next
 * later state of the same volunteer in which it does. Null if none does: the button then does
 * nothing.
 */
export function stateThatShows(from: View, shows: (view: View) => boolean): StateId | null {
  const later = STATE_IDS.slice(STATE_IDS.indexOf(from.state) + 1).filter(
    (state) => STATES[state].me === from.me.id,
  )
  return [from.state, ...later].find((state) => shows(viewOf(state))) ?? null
}

/** The world names something that this state has not: a mistake in the world, so the build fails. */
function found<T>(thing: T | undefined, what: string): T {
  if (thing === undefined) throw new Error(`The world has no ${what}`)
  return thing
}
