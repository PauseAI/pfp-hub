import Link from 'next/link'
import { membersLabel, milesLabel } from '@/lib/format'
import { at, teamApplyPage, teamPage } from '@/lib/links'
import {
  isLocal,
  ROLES,
  stateThatShows,
  TEAM_KINDS,
  type Role,
  type TeamView,
  type View,
} from '@/world'
import { Act } from './mock'
import { Badge, button, Callout, Card, CardMeta } from './ui'

/** What the volunteer is in a team, beside its name; an application that waits is ink. */
export function RoleBadge({ role }: { role: Role | null }) {
  if (!role) return null
  return role === 'applied' ? (
    <Badge icon="clock" tone="ink">
      {ROLES.applied}
    </Badge>
  ) : (
    <Badge icon={role === 'trial' ? undefined : 'check'}>{ROLES[role]}</Badge>
  )
}

/**
 * The way into a team for whoever is not in it (Spec 17). A local community is joined with one
 * click: Join leads to the state in which the volunteer is in it, where one is. A local group
 * and a national team are joined by application: "Apply to join" opens it.
 */
export function JoinTeam({
  view,
  team,
  className = button.primary,
}: {
  view: View
  team: TeamView
  className?: string
}) {
  if (team.kind !== 'community') {
    return (
      <Link
        href={at(view.state, teamApplyPage(team.slug))}
        className={`${className} min-w-[150px]`}
        data-testid="apply"
      >
        Apply to join
      </Link>
    )
  }
  const joined = stateThatShows(view, (later) =>
    later.teams.some(({ slug, joined }) => slug === team.slug && joined),
  )
  return (
    <Act
      to={joined ? at(joined, teamPage(team.slug)) : undefined}
      className={`${className} min-w-[150px]`}
      testId="join"
    >
      Join
    </Act>
  )
}

/**
 * A local team near the volunteer, with its way in on it (Spec 14.4, 18): its kind as a stamp,
 * like a card's, its name, miles and members, and Join or "Apply to join", in red on the one
 * that is the page's main action. `label` says in a word why it is there.
 */
export function NearbyTeam({
  view,
  team,
  label,
  main = true,
}: {
  view: View
  team: TeamView
  label?: string
  main?: boolean
}) {
  return (
    <Callout
      kind={TEAM_KINDS[team.kind]}
      label={label}
      title={
        <Link
          href={at(view.state, teamPage(team.slug))}
          className="hover:underline"
          data-testid="nearby-team"
        >
          {team.name}
        </Link>
      }
      action={
        <JoinTeam view={view} team={team} className={main ? button.primary : button.secondary} />
      }
      testId="nearby"
    >
      <p>
        {team.miles !== null && `${milesLabel(team.miles)} · `}
        {membersLabel(team.people.length)}
      </p>
    </Callout>
  )
}

/**
 * A team's card (Spec 18): its name, its kind as a stamp, red on a local team and blue on a
 * national one, a local team's town and miles, a
 * national team's description, how many are in it and who leads it. `standing` adds what the
 * volunteer is there.
 */
export function TeamCard({
  view,
  team,
  standing = false,
}: {
  view: View
  team: TeamView
  standing?: boolean
}) {
  const local = isLocal(team)
  return (
    <Card
      href={at(view.state, teamPage(team.slug))}
      title={team.name}
      kind={TEAM_KINDS[team.kind]}
      tone={local ? 'red' : 'blue'}
      badge={standing && <RoleBadge role={team.role} />}
      testId={`card-${team.slug}`}
    >
      {!local && <p>{team.about}</p>}
      {local && (
        <CardMeta
          icon="pin"
          parts={[team.town ?? null, team.miles === null ? null : milesLabel(team.miles)]}
        />
      )}
      <CardMeta
        icon="users"
        parts={[membersLabel(team.people.length), team.lead && `Led by ${team.lead.name}`]}
      />
    </Card>
  )
}
