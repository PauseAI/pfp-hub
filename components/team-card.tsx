import Link from 'next/link'
import { join, joinAsAdmin } from '@/app/projects/actions'
import type { TeamCard as Team } from '@/data/teams'
import { lineOf, membersLabel, milesLabel } from '@/lib/format'
import {
  isLocal,
  LOCAL_STATUS,
  TEAM_KINDS,
  TEAM_ACCESS,
  type TeamKind,
  type TeamAccess,
} from '@/lib/kinds'
import { applyPath, groupPath } from '@/lib/links'
import { Act } from './joining'
import { Badge, button, Callout, Card, CardMeta, HiddenBadge, WaitingCount } from './ui'

/** What the person is in a team, beside its name (P 17.4); an application that waits is ink. */
export function AccessBadge({ access }: { access: TeamAccess | null }) {
  if (!access) return null
  return access === 'applied' ? (
    <Badge icon="clock" tone="ink">
      {TEAM_ACCESS.applied}
    </Badge>
  ) : (
    <Badge icon={access === 'trial' ? undefined : 'check'}>{TEAM_ACCESS[access]}</Badge>
  )
}

/**
 * How far a local group is (Spec 12), beside its kind wherever that shows: "Forming" (the
 * data's local community) or "Established" (the data's local group), in ink, which tips no
 * screen's balance of red and blue. Nothing for a national team.
 */
export function GroupStatus({ kind }: { kind: TeamKind }) {
  if (kind === 'national_team') return null
  return (
    <Badge tone="ink" testId="status">
      {LOCAL_STATUS[kind]}
    </Badge>
  )
}

/**
 * The way into a team for whoever has no part in it (P 17; `team.way`): a local group, forming
 * or established, is joined with one click; a national team by application, which "Apply to
 * join" opens; an admin joins one at once (rule 17).
 */
export function JoinTeam({ team, className = button.primary }: { team: Team; className?: string }) {
  const wide = `${className} min-w-[150px]`
  if (team.way === 'apply') {
    return (
      <Link href={applyPath(team)} className={wide} data-testid="apply">
        Apply to join
      </Link>
    )
  }
  if (team.way === null) return null
  return (
    <Act
      action={team.way === 'admin' ? joinAsAdmin : join}
      slug={team.slug}
      className={wide}
      testId="join"
    >
      Join
    </Act>
  )
}

/**
 * A local group near the person, at the top of Teams, with its way in on it (P 18): its kind
 * as a stamp, like a card's, with its status, its name, miles and members, and Join, in red on
 * the one that is the page's main action.
 */
export function NearbyTeam({ team, main }: { team: Team; main: boolean }) {
  return (
    <Callout
      kind={TEAM_KINDS[team.kind]}
      status={<GroupStatus kind={team.kind} />}
      title={
        <Link href={groupPath(team)} className="hover:underline" data-testid="nearby-team">
          {team.name}
        </Link>
      }
      action={<JoinTeam team={team} className={main ? button.primary : button.secondary} />}
      testId="nearby"
    >
      <p>
        {team.miles !== null && `${milesLabel(team.miles)} · `}
        {membersLabel(team.size)}
      </p>
    </Callout>
  )
}

/**
 * A team's card (P 18): its name, its kind as a stamp, red on a local group with its status
 * and blue on a national team, a local group's town and miles, a national team's description,
 * how many are in it and who leads it. `standing` adds what the person is there. Whoever
 * manages it sees that it is hidden, and how many applications wait.
 */
export function TeamCard({ team, standing = false }: { team: Team; standing?: boolean }) {
  const local = isLocal(team.kind)
  return (
    <Card
      href={groupPath(team)}
      title={team.name}
      kind={TEAM_KINDS[team.kind]}
      status={local && <GroupStatus kind={team.kind} />}
      tone={local ? 'red' : 'blue'}
      badge={
        <span className="flex flex-wrap gap-2">
          {standing && <AccessBadge access={team.access} />}
          <HiddenBadge hidden={team.hidden} />
          <WaitingCount count={team.waiting} label />
        </span>
      }
      testId={`card-${team.slug}`}
    >
      {!local && <p>{lineOf(team.description)}</p>}
      {local && (
        <CardMeta
          icon="pin"
          parts={[team.place || null, team.miles === null ? null : milesLabel(team.miles)]}
        />
      )}
      <CardMeta
        icon="users"
        parts={[membersLabel(team.size), team.lead && `Led by ${team.lead.name}`]}
      />
    </Card>
  )
}
