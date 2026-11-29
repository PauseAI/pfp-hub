import Link from 'next/link'
import { lineOf, membersLabel, milesLabel } from '@/lib/format'
import { at, groupPage } from '@/lib/links'
import {
  GROUPS,
  milesBetween,
  person,
  placeOf,
  RALLY_TASKS,
  type Group,
  type PersonId,
  type Task,
  type View,
} from '@/world'
import { Icon } from './icon'
import { Badge, Card, CardMeta } from './ui'

/**
 * A team's or a project's card, as on `main` (its components/team-card.tsx, project-card.tsx):
 * its name, what it is as a stamp, the line of its description or a local group's town and
 * miles, and for a member of a collab their task. `ofTeam` leaves the team out: on its page.
 */
export function GroupCard({
  view,
  group,
  ofTeam = false,
}: {
  view: View
  group: Group
  ofTeam?: boolean
}) {
  const me = view.me.id
  const inside = group.members.includes(me)
  const team = GROUPS.find((each) => each.slug === group.team)
  const task = inside && group.slug === 'raleigh-rally' && RALLY_TASKS.find(mine(me))
  return (
    <Card
      href={at(view.state, groupPage(group))}
      title={group.name}
      kind={group.what}
      tone={group.what === 'Quest' ? 'blue' : 'red'}
      status={
        group.kind === 'team' && (
          <Badge tone="ink" testId="status">
            Established
          </Badge>
        )
      }
      badge={
        inside &&
        (group.kind === 'team' ? (
          <Badge icon="check">{group.lead === me ? 'Lead' : 'Team member'}</Badge>
        ) : (
          ofTeam && <Badge icon="check">Joined</Badge>
        ))
      }
      testId={`card-${group.slug}`}
    >
      {group.town ? (
        <CardMeta
          icon="pin"
          parts={[placeOf(group.town), milesLabel(milesBetween(view.me.town, group.town))]}
        />
      ) : (
        <p>{lineOf(group.description)}</p>
      )}
      {group.time && <CardMeta icon="clock" parts={[group.time]} />}
      {group.kind === 'team' && (
        <CardMeta
          icon="users"
          parts={[
            membersLabel(group.members.length),
            group.lead && `Led by ${person(group.lead).name}`,
          ]}
        />
      )}
      {team && !ofTeam && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Icon name="users" className="text-blue" />
          <Link
            href={at(view.state, groupPage(team))}
            className="relative underline hover:text-blue"
          >
            {team.name}
          </Link>
        </p>
      )}
      {task && (
        <p className="mt-auto pt-2">
          <strong>Your task:</strong> {task.title}
        </p>
      )}
    </Card>
  )
}

const mine = (me: PersonId) => (task: Task) => task.who === me && !task.done
