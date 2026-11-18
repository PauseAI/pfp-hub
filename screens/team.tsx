import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { DiscordBar, DocList } from '@/components/mock'
import { ProjectCard } from '@/components/project-card'
import { ProjectForm } from '@/components/project-form'
import { JoinTeam, RoleBadge } from '@/components/team-card'
import {
  Block,
  button,
  Crumb,
  Empty,
  Folded,
  FootLink,
  Grid,
  MetaItem,
  MetaList,
  PageHead,
  PersonList,
  textLink,
} from '@/components/ui'
import { firstNameOf, membersLabel, milesLabel } from '@/lib/format'
import {
  at,
  becomeGroupPage,
  personPage,
  projectPage,
  teamPage,
  teamProjectPage,
} from '@/lib/links'
import {
  isLocal,
  LOCAL_START,
  ROLES,
  stateThatShows,
  TEAM_KINDS,
  TEMPLATES,
  viewOf,
  type TeamView,
  type Template,
  type View,
} from '@/world'

/**
 * A team's page (Spec 19), the same for everyone, top to bottom: the description, what the
 * team does and who should apply, with Join or "Apply to join" for whoever is not in it, and
 * folded away for its members; for its members the Discord channel, where its projects are
 * talked about too; for a community's members "Get started with local organizing", what to do
 * first, which stands in for a quest; for its members the team's resources; its projects, all
 * of them; for its members "Start a team project", in a local team with the templates as
 * suggestions; who is in it. A member of a community has, at the foot, the community's
 * application to become a local group.
 */
export function TeamPage({ view, team }: { view: View; team: TeamView }) {
  // Its lead, team members and trial team members have the same rights.
  const member = team.joined
  const projects = view.projects.filter(
    (project) => project.team?.slug === team.slug && !project.ended,
  )
  const suggestions = isLocal(team) ? TEMPLATES : []
  // Lead, team members, trial team members.
  const order = Object.keys(ROLES)
  const people = [...team.people].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
  const about = (
    <Markdown state={view.state}>{[team.about, team.more].filter(Boolean).join('\n\n')}</Markdown>
  )

  return (
    <HubFrame view={view} tab="teams" wide>
      <Crumb href={at(view.state, 'teams')}>Teams</Crumb>
      <PageHead
        eyebrow={TEAM_KINDS[team.kind]}
        title={team.name}
        badge={<RoleBadge role={team.role} />}
        action={team.role === null && <JoinTeam view={view} team={team} />}
      >
        <MetaList>
          {team.town && (
            <MetaItem icon="pin">
              {team.town}
              {team.miles !== null && ` · ${milesLabel(team.miles)}`}
            </MetaItem>
          )}
          {team.lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link
                href={at(view.state, personPage(team.lead.id, view.me.id))}
                className={textLink}
                data-testid="lead"
              >
                {team.lead.name}
              </Link>
            </MetaItem>
          )}
          <MetaItem icon="users">{membersLabel(team.people.length)}</MetaItem>
        </MetaList>
        {team.role === 'applied' && team.lead && (
          <p className="mt-4" data-testid="pending">
            {firstNameOf(team.lead.name)} usually reviews applications within two days.
          </p>
        )}
      </PageHead>

      {member ? (
        <Folded title={`About ${team.name}`}>{about}</Folded>
      ) : (
        <div data-testid="about">{about}</div>
      )}

      {member && <DiscordBar name={team.name} />}
      {member && team.kind === 'community' && (
        <Block title={LOCAL_START.title} testId="local-start">
          <Markdown state={view.state}>{LOCAL_START.steps}</Markdown>
          <div className="mt-4">
            <DocList docs={[LOCAL_START.doc]} />
          </div>
        </Block>
      )}
      {member && team.docs && (
        <Block title="Resources" testId="resources">
          <DocList docs={team.docs} />
        </Block>
      )}

      <Block title="Projects" testId="projects">
        {projects.length > 0 ? (
          <Grid>
            {projects.map((project) => (
              <ProjectCard key={project.slug} view={view} project={project} standing ofTeam />
            ))}
          </Grid>
        ) : (
          <Empty testId="no-projects">No projects yet.</Empty>
        )}
      </Block>

      {member && (
        <Block title="Start a team project" testId="start-project">
          {suggestions.length > 0 && (
            <ul className="mb-4 border-2 border-ink bg-paper">
              {suggestions.map((suggestion) => (
                <li
                  key={suggestion.slug}
                  className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-line px-4 py-3.5 not-first:border-t"
                  data-testid="suggestion"
                >
                  <div className="flex min-w-0 flex-1 basis-[260px] flex-col gap-1.5">
                    <p className="text-[17px] font-bold">{suggestion.name}</p>
                    <p>{suggestion.line}</p>
                    <DocList docs={[suggestion.doc]} />
                  </div>
                  <Link
                    href={at(view.state, teamProjectPage(team.slug, suggestion.slug))}
                    className={button.small}
                    data-testid="start-suggestion"
                  >
                    Start
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={at(view.state, teamProjectPage(team.slug))}
            className={button.small}
            data-testid="start-own"
          >
            {suggestions.length > 0 ? 'Start something else' : 'Create a project'}
          </Link>
        </Block>
      )}

      <Block title="Members" testId="members">
        <PersonList
          people={people.map(({ person, role }) => ({
            id: person.id,
            name: person.name,
            href: at(view.state, personPage(person.id, view.me.id)),
            note: role === 'lead' ? 'lead' : role === 'trial' ? 'trial team member' : undefined,
          }))}
        />
      </Block>

      {member && team.kind === 'community' && (
        <FootLink
          href={at(view.state, becomeGroupPage(team.slug))}
          testId="become-group"
          label="Apply to become a local group"
        />
      )}
    </HubFrame>
  )
}

/**
 * "Start a team project" (Spec 19): the form of "Create a project", empty or filled in from a
 * template, which is where a suggestion's Start leads. Create leads to the project the
 * volunteer has started from that template in this team, in the state that has it.
 */
export function TeamProjectPage({
  view,
  team,
  template,
}: {
  view: View
  team: TeamView
  template?: Template
}) {
  const started = (later: View) =>
    later.projects.find(
      (project) =>
        project.team?.slug === team.slug &&
        project.name === template?.name &&
        project.creator?.id === later.me.id,
    )
  const created = stateThatShows(view, (later) => started(later) !== undefined)
  const back = at(view.state, teamPage(team.slug))
  return (
    <HubFrame view={view} tab="teams">
      <Crumb href={back}>{team.name}</Crumb>
      <PageHead eyebrow={team.name} title="Start a team project" />
      <ProjectForm
        to={created ? at(created, projectPage(started(viewOf(created))!.slug)) : undefined}
        back={back}
        template={template}
        pageOf={(slug) => at(view.state, teamProjectPage(team.slug, slug))}
      />
    </HubFrame>
  )
}
