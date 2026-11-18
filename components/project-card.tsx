import Link from 'next/link'
import { at, projectPage, teamPage } from '@/lib/links'
import { ENDINGS, PROJECT_KINDS, START, type ProjectView, type View } from '@/world'
import { Icon } from './icon'
import { Badge, Card, CardMeta, Chip } from './ui'

/** How a project ended, beside its name: Done in blue with its check, Cancelled in red. */
export function Ended({ how }: { how: keyof typeof ENDINGS }) {
  return how === 'done' ? (
    <Badge icon="check">{ENDINGS.done}</Badge>
  ) : (
    <Badge tone="red">{ENDINGS.cancelled}</Badge>
  )
}

/**
 * A project's card (Spec 14.5): its name, the stamp Quest (blue) or Collab (red), a line of
 * description, the time it takes and its team, which opens the team's page. On one the
 * volunteer is in: their next step, or their task. Get started says "Start here" until its
 * steps are done. `standing` adds "Joined" where they are in it and joined it themselves: in a
 * list of projects that are not all theirs. `ofTeam` leaves the team out: on the team's own page.
 */
export function ProjectCard({
  view,
  project,
  standing = false,
  ofTeam = false,
}: {
  view: View
  project: ProjectView
  standing?: boolean
  ofTeam?: boolean
}) {
  const isStart = project.slug === START
  const step = project.next === null ? null : project.steps[project.next]
  const task = project.tasks.find((task) => task.mine && !task.done)
  return (
    <Card
      href={at(view.state, projectPage(project.slug))}
      title={project.name}
      kind={PROJECT_KINDS[project.kind]}
      tone={project.kind === 'quest' ? 'blue' : 'red'}
      badge={
        project.ended ? (
          <Ended how={project.ended} />
        ) : project.listing === 'waiting' ? (
          <Badge icon="clock" tone="ink">
            Waiting for approval
          </Badge>
        ) : isStart && step ? (
          <Chip>Start here</Chip>
        ) : (
          standing &&
          project.joined &&
          !isStart &&
          !project.enrolls && <Badge icon="check">Joined</Badge>
        )
      }
      testId={`card-${project.slug}`}
    >
      <p>{project.line}</p>
      <CardMeta icon="clock" parts={[project.time]} />
      {project.team && !ofTeam && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Icon name="users" className="text-blue" />
          <Link
            href={at(view.state, teamPage(project.team.slug))}
            className="relative underline hover:text-blue"
            data-testid="card-team"
          >
            {project.team.name}
          </Link>
        </p>
      )}
      {project.joined && !project.ended && (step || task) && (
        <div className="mt-auto pt-2">
          {step && (
            <>
              <p>
                <strong>Up next:</strong> {step.title}
              </p>
              <p className="text-sm text-muted">
                {project.done.length} of {project.steps.length} steps done
              </p>
            </>
          )}
          {task && (
            <p>
              <strong>Your task:</strong> {task.title}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
