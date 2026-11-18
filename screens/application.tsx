import type { ReactNode } from 'react'
import { Choice, FormActions, FormCard, TextArea } from '@/components/form'
import { HubFrame, type Tab } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { Act } from '@/components/mock'
import { button, Crumb, PageHead, PrivacyLink } from '@/components/ui'
import { at, projectPage, teamPage } from '@/lib/links'
import {
  LEADING,
  LOCAL_GROUP,
  stateThatShows,
  type ProjectView,
  type TeamView,
  type View,
} from '@/world'

/**
 * An application to a team or a project, as today's apply page: what is applied for, what it
 * is about where that needs saying, the questions, and "Send application", which leads to
 * `to`: the page that shows the application sent, where a state has one.
 */
function Application({
  view,
  tab = 'teams',
  back,
  backLabel,
  title,
  about,
  to,
  children,
}: {
  view: View
  tab?: Tab
  back: string
  backLabel: string
  title: string
  about?: string
  to?: string
  children: ReactNode
}) {
  return (
    <HubFrame view={view} tab={tab}>
      <Crumb href={back}>{backLabel}</Crumb>
      <PageHead eyebrow="Apply" title={title} />
      {about && (
        <div className="mb-7" data-testid="about">
          <Markdown state={view.state}>{about}</Markdown>
        </div>
      )}
      <FormCard testId="apply-form">
        {children}
        {/* The red button may come when the page's blue title is out of sight: a blue rule
            stands above it, as on today's apply page. */}
        <div className="border-t-[6px] border-blue pt-5">
          <FormActions>
            <Act to={to} className={button.primary} testId="send-application">
              Send application
            </Act>
            <PrivacyLink />
          </FormActions>
        </div>
      </FormCard>
    </HubFrame>
  )
}

/**
 * Applying to a local group or a national team (Spec 17): one question, as today. Sending it
 * leads to the state in which the volunteer waits on this application.
 */
export function TeamApplyPage({ view, team }: { view: View; team: TeamView }) {
  const sent = stateThatShows(view, (later) =>
    later.teams.some(({ slug, role }) => slug === team.slug && role === 'applied'),
  )
  return (
    <Application
      view={view}
      back={at(view.state, teamPage(team.slug))}
      backLabel={team.name}
      title={team.name}
      to={sent ? at(sent, teamPage(team.slug)) : undefined}
    >
      <TextArea name="text" label="Why would you like to join?" rows={6} testId="answer" />
    </Application>
  )
}

/**
 * Applying to a project that is joined by application (Spec 15.3): the questions its creator
 * set. One without questions has no such page: there "Apply to join" is the whole application.
 */
export function ProjectApplyPage({ view, project }: { view: View; project: ProjectView }) {
  return (
    <Application
      view={view}
      tab="projects"
      back={at(view.state, projectPage(project.slug))}
      backLabel={project.name}
      title={project.name}
    >
      {(project.questions ?? []).map((question, index) => (
        <TextArea key={question} name={`answer-${index}`} label={question} rows={3} />
      ))}
    </Application>
  )
}

/** "Apply to lead a local group" (Spec 18), from the foot of Teams: today's questions. */
export function LeadPage({ view }: { view: View }) {
  return (
    <Application
      view={view}
      back={at(view.state, 'teams')}
      backLabel="Teams"
      title="Lead a local group"
      about={LEADING.about}
    >
      {LEADING.questions.map((question, index) => (
        <TextArea key={question} name={`answer-${index}`} label={question} rows={3} />
      ))}
    </Application>
  )
}

/**
 * A community's application to become a local group (Spec 17.1, 19), which any of its members
 * sends: who would lead it, since a community has no lead and a group has one, and what the
 * community has done.
 */
export function BecomeGroupPage({ view, team }: { view: View; team: TeamView }) {
  return (
    <Application
      view={view}
      back={at(view.state, teamPage(team.slug))}
      backLabel={team.name}
      title="Become a local group"
      about={LOCAL_GROUP}
    >
      <Choice
        name="lead"
        legend="Who would lead the group?"
        options={Object.fromEntries(team.people.map(({ person }) => [person.id, person.name]))}
        testId="lead"
      />
      <TextArea name="done" label="What has your community done so far?" rows={4} testId="answer" />
    </Application>
  )
}
