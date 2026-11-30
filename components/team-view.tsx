import Link from 'next/link'
import { Fragment } from 'react'
import { leaveGroup } from '@/app/projects/actions'
import type { GroupMessaging } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectCard as Project } from '@/data/projects'
import type { RoleName, TeamPage } from '@/data/teams'
import { discordOn, LOCAL_ORGANIZING } from '@/lib/discord'
import { firstNameOf, membersLabel, milesLabel } from '@/lib/format'
import { isLocal, TEAM_KINDS } from '@/lib/kinds'
import {
  becomeGroupPath,
  dmPath,
  groupPath,
  managePath,
  profilePath,
  rolePath,
  teamProjectPath,
} from '@/lib/links'
import { DiscordNotice } from './discord'
import { HubFrame } from './hub-frame'
import { DiscordBar, Leave, Pending } from './joining'
import { Markdown } from './markdown'
import { ProjectCard } from './project-card'
import { ChannelActions } from './project-view'
import { GroupStatus, JoinTeam, AccessBadge } from './team-card'
import {
  Block,
  button,
  Crumb,
  EmailedNearby,
  Empty,
  Folded,
  FootLink,
  Grid,
  HiddenBadge,
  MetaItem,
  MetaList,
  PageHead,
  PersonList,
  textLink,
  WaitingCount,
} from './ui'

// A team's page (P 19; rule 40), the same for everyone in the hub, top to bottom: its kind, and
// beside its name a local group's status (Spec 12); the description, what the team does and
// who should apply, with Join or "Apply to join" for whoever has no part in it, and folded away
// for whoever is in it; for those the Discord channel, where its projects are talked about
// too (a local group has one only from before 2026-11-24: Spec 17.3), below it in a local
// group, to whoever has connected Discord, the channel of everyone who organizes locally
// (`LOCAL_ORGANIZING`), and the team's resources; its projects, all of them, for the members
// of a forming group first the quest that comes with one, and for whoever is in the team
// "Create team project" below them (Spec 21.4); who is in it, by what they are there, each
// with the roles they hold, and below them the roles nobody holds, each role opening its page
// (rule 53; since 2026-11-29). At the foot, for a forming group's member its application to
// become established (Spec 15), and Leave (rule 21). Whoever manages it gets Manage beside the
// link back, with the number of applications that wait, and so does a forming group's member,
// who edits its description and resources there (rule 39). What differs follows from the data
// (`TeamPage`): nothing here asks who the person is. No page shows its invite link (rule 52;
// since 2026-11-29). With messaging (the vault's project ",implement messaging in the hub",
// Spec 31.1; its prototype's screens 18 and 19): "Open channel" beside its name for whoever
// opens its channel, "Ask a question" beside Join for anyone else, which goes to its lead, and
// "Message" beside each member who has messaging.

const NOTES = { lead: 'lead', member: undefined, trial: 'trial team member' }

/** Roles by name, each a link to its page (rule 53), in the color of the line they stand in. */
function RoleLinks({ team, roles }: { team: TeamPage; roles: RoleName[] }) {
  return roles.map((role, index) => (
    <Fragment key={role.id}>
      {index > 0 && ', '}
      <Link href={rolePath(team, role.id)} className="hover:underline" data-testid="role">
        {role.name}
      </Link>
    </Fragment>
  ))
}

export function TeamView({
  person,
  team,
  projects,
  discord,
  emailed,
  messaging = null,
}: {
  person: Person
  team: TeamPage
  projects: Project[]
  /** How "Connect Discord" ended, from the query. */
  discord?: string | string[]
  /** To how many members near it an admin's adding it emailed it (rule 64), from the query. */
  emailed?: string | string[]
  /** What the page offers of its channel (data/messages.ts, `groupMessaging`). */
  messaging?: GroupMessaging | null
}) {
  // Its lead, team members and trial team members have the same rights (rule 41).
  const inside = team.leave !== null
  const about = (
    <>
      {team.description && <Markdown>{team.description}</Markdown>}
      {team.expectations && (
        <Block
          title={team.lead ? `What ${firstNameOf(team.lead.name)} expects` : 'What we expect'}
          testId="expectations"
        >
          <div className="border-l-4 border-blue py-1 pl-[18px]">
            <Markdown>{team.expectations}</Markdown>
          </div>
        </Block>
      )}
    </>
  )
  return (
    <HubFrame person={person} tab="teams" wide>
      <Crumb
        href="/teams"
        aside={
          team.canEdit && (
            <Link href={managePath(team)} className={`${button.tool} gap-2`} data-testid="manage">
              Manage <WaitingCount count={team.waiting} />
            </Link>
          )
        }
      >
        Teams
      </Crumb>
      <PageHead
        title={team.name}
        badge={
          <>
            <GroupStatus kind={team.kind} />
            <AccessBadge access={team.access} />
            <HiddenBadge hidden={team.hidden} />
          </>
        }
        action={
          messaging ? (
            <div className="flex flex-wrap items-center gap-3">
              {!inside && <JoinTeam team={team} />}
              <ChannelActions
                group={team}
                messaging={messaging}
                alone={inside || team.way === null}
              />
            </div>
          ) : (
            !inside && <JoinTeam team={team} />
          )
        }
      >
        <MetaList>
          <MetaItem>{TEAM_KINDS[team.kind]}</MetaItem>
          {(team.place || team.miles !== null) && (
            <MetaItem icon="pin">
              <span data-testid="place">
                {[team.place, team.miles === null ? null : milesLabel(team.miles)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </MetaItem>
          )}
          {team.lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link href={profilePath(team.lead.id)} className={textLink} data-testid="lead">
                {team.lead.name}
              </Link>
            </MetaItem>
          )}
          <MetaItem icon="users">
            <span data-testid="size">{membersLabel(team.size)}</span>
          </MetaItem>
        </MetaList>
        {team.access === 'applied' && <Pending slug={team.slug} reviewer={team.lead?.name} />}
        <DiscordNotice status={discord} />
        <EmailedNearby count={emailed} className="mt-4" />
      </PageHead>

      {inside ? (
        <Folded title={`About ${team.name}`}>{about}</Folded>
      ) : (
        <div data-testid="about">{about}</div>
      )}

      {inside && discordOn() && (
        <DiscordBar
          person={person}
          channel={team.discord && { name: team.name, ...team.discord }}
          also={isLocal(team.kind) ? LOCAL_ORGANIZING : undefined}
          back={groupPath(team)}
        />
      )}
      {team.resources && (
        <Block title="Resources" testId="resources">
          <Markdown>{team.resources}</Markdown>
        </Block>
      )}

      <Block title="Projects" testId="projects">
        {projects.length > 0 ? (
          <Grid>
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} standing ofTeam />
            ))}
          </Grid>
        ) : (
          <Empty testId="no-projects">No projects yet.</Empty>
        )}
        {inside && (
          <p className="mt-4">
            <Link
              href={teamProjectPath(team)}
              className={button.secondary}
              data-testid="create-project"
            >
              Create team project
            </Link>
          </p>
        )}
      </Block>

      <Block title="Members" testId="members">
        {/* A forming group that an admin added has nobody in it yet (since 2026-11-30). */}
        {team.size === 0 ? (
          <Empty testId="no-members">No members yet.</Empty>
        ) : (
          <PersonList
            people={team.members.map(({ id, name, access, roles, messaging }) => ({
              id,
              name,
              href: profilePath(id),
              note: NOTES[access],
              more: roles.length > 0 && <RoleLinks team={team} roles={roles} />,
              dm: messaging ? dmPath(id) : null,
            }))}
          />
        )}
        {team.openRoles.length > 0 && (
          <p className="mt-4 text-[15px] text-muted" data-testid="open-roles">
            Open roles: <RoleLinks team={team} roles={team.openRoles} />
          </p>
        )}
      </Block>

      {team.becoming === 'open' && (
        <FootLink
          href={becomeGroupPath(team)}
          testId="become-group"
          label="Apply to become an established group"
        />
      )}
      {team.becoming === 'waiting' && (
        <div className="mt-11 border-t border-line pt-6">
          <p role="status" className="border-l-4 border-blue pl-3 font-bold" data-testid="becoming">
            Your group’s application to become established is in.
          </p>
        </div>
      )}
      {team.leave && (
        <div className={team.becoming ? 'mt-6' : 'mt-12'}>
          <Leave
            action={leaveGroup}
            what="team"
            name={team.name}
            slug={team.slug}
            lead={team.leave === 'lead'}
            admin={person.isAdmin}
          />
        </div>
      )}
    </HubFrame>
  )
}
