import Link from 'next/link'
import { progressOf } from '@/data/groups'
import type { ProjectCard as Project } from '@/data/projects'
import type { Ending } from '@/generated/prisma/client'
import { lineOf } from '@/lib/format'
import { groupPath } from '@/lib/links'
import { EventMark, KIND, NextEvent } from './group-cards'
import { Icon } from './icon'
import { Badge, Card, CardMeta, Chip, HiddenBadge, WaitingCount } from './ui'

/** How a project ended, beside its name: Done in blue with its check, Cancelled in red. */
export function Ended({ how }: { how: Ending }) {
  return how === 'done' ? <Badge icon="check">Done</Badge> : <Badge tone="red">Cancelled</Badge>
}

/**
 * Where a project stands for the person, beside its name, on its card and its page: how it
 * ended; that it waits to be listed; that their application waits; with `joined`, that they
 * joined it. Nothing otherwise, and never "Joined" on a quest nobody joins.
 */
export function ProjectBadge({
  project,
  joined = false,
}: {
  project: Pick<Project, 'ended' | 'listing' | 'membership' | 'enrolls'>
  joined?: boolean
}) {
  if (project.ended) return <Ended how={project.ended} />
  if (project.listing) {
    return (
      <Badge icon="clock" tone="ink">
        Waiting for approval
      </Badge>
    )
  }
  if (project.membership === 'pending') {
    return (
      <Badge icon="clock" tone="ink">
        Application sent
      </Badge>
    )
  }
  const shows = joined && project.membership === 'member' && project.enrolls === null
  return shows ? <Badge icon="check">Joined</Badge> : null
}

/**
 * A project's card (P 14.5): its name, the stamp Quest (blue) or Collab (red), the line of its
 * description, the time it takes and its team, which opens the team's page. On one the person
 * is in: their next step, or their task. Get started says "Start here" until its steps are
 * done, but for the optional one (`progressOf`). `standing` adds "Joined" where they joined it: in a list of projects that are not all
 * theirs. `ofTeam` leaves the team out: on the team's own page. Whoever manages it sees that
 * it is hidden, and how many applications wait.
 */
export function ProjectCard({
  project,
  standing = false,
  ofTeam = false,
}: {
  project: Project
  standing?: boolean
  ofTeam?: boolean
}) {
  const isMember = project.membership === 'member' && !project.ended
  const progress = progressOf(project.steps)
  const next = isMember ? progress.next : undefined
  const starts = project.enrolls === 'everyone' && next !== undefined
  return (
    <Card
      href={groupPath(project)}
      title={project.name}
      kind={KIND[project.kind]}
      tone={project.kind === 'quest' ? 'blue' : 'red'}
      badge={
        <span className="flex flex-wrap gap-2">
          {starts ? <Chip>Start here</Chip> : <ProjectBadge project={project} joined={standing} />}
          <HiddenBadge hidden={project.hidden} />
          <WaitingCount count={project.waiting} label />
        </span>
      }
      testId={`card-${project.slug}`}
    >
      <p>{lineOf(project.description)}</p>
      {!project.ended && <NextEvent group={project} />}
      <CardMeta icon="clock" parts={[project.commitment]} />
      {project.team && !ofTeam && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Icon name="users" className="text-blue" />
          <Link
            href={groupPath(project.team)}
            className="relative underline hover:text-blue"
            data-testid="card-team"
          >
            {project.team.name}
          </Link>
        </p>
      )}
      {!project.ended && ((isMember && progress.of > 0) || project.task) && (
        <div className="mt-auto pt-2">
          {next && (
            <p>
              <strong>Up next:</strong> {next.isEvent && <EventMark />}
              {next.title}
            </p>
          )}
          {isMember && progress.of > 0 && (
            <p className="text-sm text-muted">{`${progress.done} of ${progress.of} steps done`}</p>
          )}
          {project.task && (
            <p>
              <strong>Your task:</strong> {project.task}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
