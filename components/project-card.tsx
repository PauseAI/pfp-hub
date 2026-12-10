import Link from 'next/link'
import { progressOf } from '@/data/groups'
import type { ProjectCard as Project, Template } from '@/data/projects'
import type { Ending } from '@/generated/prisma/client'
import { lineOf, progressLabel } from '@/lib/format'
import { groupPath, managePath, NEW_TEMPLATE_PATH } from '@/lib/links'
import { EventMark, NextEvent } from './group-cards'
import { Icon } from './icon'
import {
  Badge,
  Block,
  button,
  Card,
  CardMeta,
  Chip,
  Empty,
  Grid,
  HiddenBadge,
  WaitingCount,
} from './ui'

/** How a project ended, beside its name: Done in blue with its check, Cancelled in red. */
export function Ended({ how }: { how: Ending }) {
  return how === 'done' ? <Badge icon="check">Done</Badge> : <Badge tone="red">Cancelled</Badge>
}

/**
 * Where a project stands for the person, beside its name, on its card and its page: how it
 * ended; that it waits to be listed; that their application waits; with `joined`, that they
 * joined it. Nothing otherwise, and never "Joined" on a project nobody joins.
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
 * A project's card (P 14.5): its name, the line of its description, the time it takes and its
 * team, which opens the team's page; no stamp of its kind (since 2026-12-10, when Quest and
 * Collab went: the vault's item "consider revamping projects so it's not project level quest
 * vs collab but task level", Spec 1). On one the person is in: their next task for everyone,
 * with how many of them they did, and their own task. Get started says "Start here" until its
 * tasks are done, but for the optional one (`progressOf`). `standing` adds "Joined" where they
 * joined it: in a list of projects that are not all theirs. `ofTeam` leaves the team out: on
 * the team's own page. Whoever manages it sees that it is hidden, and how many applications
 * wait.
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
  const progress = progressOf(project.forEveryone)
  const next = isMember ? progress.next : undefined
  const starts = project.enrolls === 'everyone' && next !== undefined
  return (
    <Card
      href={groupPath(project)}
      title={project.name}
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
            <p className="text-sm text-muted">{progressLabel(progress)}</p>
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

/**
 * A template on Resources (the vault's project ",get protest project template live on the hub",
 * Spec 14 and 14.1): a project's card made smaller, with less on it: "Hidden" where it is,
 * Manage for whoever manages it, and the line on what it is a template for, which is not its
 * description (a copy gets that). The card opens the template's page, where nobody joins it,
 * and "Use this template" starts a project from it.
 */
export function TemplateCard({ template }: { template: Template }) {
  return (
    <Card
      href={groupPath(template)}
      title={template.name}
      status={<HiddenBadge hidden={template.hidden} />}
      badge={
        template.manages && (
          <Link
            href={managePath(template)}
            className={`${button.tool} relative z-[1]`}
            data-testid="manage"
          >
            Manage
          </Link>
        )
      }
      small
      testId="template"
    >
      {template.templateLine && (
        <p className="text-[15px]" data-testid="template-line">
          {template.templateLine}
        </p>
      )}
    </Card>
  )
}

/**
 * Resources' "Templates", for everyone in the hub (since 2026-11-28): every template that shows
 * to the person as its card, or that there is none; below them, for admins (`creates`), "Create
 * a template" (rule 47; since 2026-11-29).
 */
export function Templates({ templates, creates }: { templates: Template[]; creates: boolean }) {
  return (
    <Block title="Templates" id="templates" testId="templates">
      {templates.length > 0 ? (
        <Grid>
          {templates.map((template) => (
            <TemplateCard key={template.slug} template={template} />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-templates">No templates yet.</Empty>
      )}
      {creates && (
        <Link
          href={NEW_TEMPLATE_PATH}
          className={`${button.tool} mt-4`}
          data-testid="create-template"
        >
          Create a template
        </Link>
      )}
    </Block>
  )
}
