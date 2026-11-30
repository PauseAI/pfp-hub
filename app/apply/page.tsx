import { redirect } from 'next/navigation'
import { CheckBox, FormActions, FormCard, Note } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, PageHead, PrivacyLink } from '@/components/ui'
import { AccountFoot, ApplicationFields, WhoSees } from '@/components/way-in'
import type { Person } from '@/data/people'
import { entersWithoutApplying, inHub } from '@/data/rules'
import { EVENTS_URL } from '@/lib/links'
import { answersNotice, hasProfile } from '@/lib/profile'
import { requirePerson } from '@/lib/session'
import { sendAnswers } from './actions'

// The way in for whoever has signed up (the project ",create hub v2", Spec 6, 7; P 11, 12),
// where every page of the hub sends them: the application, and once it is sent the waiting
// page, each with Sign out and Delete account at its foot and nothing of the hub around it.
// Name and ZIP code came with the signup, so they are not asked again. Whoever was rejected
// finds the form filled in with what they sent. What was sent can be neither read nor changed
// while it waits. Whoever is invited does not apply: `/join` lets them in (Spec 11).
//
// For whoever is in the hub without the answers their profile shows (Spec 8; `hasProfile`),
// the same questions but the one on events are behind the callout on Projects, as "Tell us
// about yourself", until they are answered (since 2026-11-29: before, the one on events too).
//
// A form that comes back keeps the box to commit as it was sent (`committed`), and its notice
// names what is missing of how they heard about us where that alone is (`answersNotice`).
export default async function ApplyPage({ searchParams }: PageProps<'/apply'>) {
  const person = await requirePerson()
  const { error, committed } = await searchParams
  if (entersWithoutApplying(person)) redirect('/join')
  if (person.standing === 'applied') return <Waiting person={person} />
  const inside = inHub(person)
  if (inside && hasProfile(person)) redirect('/')

  return (
    <HubFrame person={person} tab={inside ? 'projects' : undefined}>
      {inside && <Crumb href="/">Projects</Crumb>}
      {inside ? <PageHead title="Tell us about yourself" /> : <PageHead title="Apply to join" />}
      <FormCard
        action={sendAnswers}
        notice={error ? answersNotice(person, !inside) : undefined}
        testId="application"
      >
        <ApplicationFields person={person} application={!inside} />
        {!inside && (
          <div className="flex flex-col gap-1.5 border-l-4 border-red pl-3">
            <CheckBox
              name="commitment"
              label="Over the next month I’ll put in at least 5 hours."
              defaultChecked={Boolean(error && committed)}
              required
              testId="commitment"
            />
            <Note of="commitment">
              Membership starts as a one-month trial. After it you can renew this and ask to become
              a permanent member.
            </Note>
          </div>
        )}
        <WhoSees
          answers={
            inside
              ? 'what you answer here'
              : 'your answers here, except how you heard about us and whether you’ve been to our events'
          }
        />
        <FormActions>
          <button className={button.primary} data-testid="apply">
            {inside ? 'Save' : 'Apply'}
          </button>
          <PrivacyLink />
        </FormActions>
      </FormCard>
      {!inside && <AccountFoot />}
    </HubFrame>
  )
}

/** After Apply, until the answer (P 12): nothing of the hub is open yet. */
function Waiting({ person }: { person: Person }) {
  return (
    <HubFrame person={person}>
      <PageHead title="Your application is in" />
      <p className="text-lg" data-testid="waiting-status">
        We’ll email you our answer, usually within a day.
      </p>
      <p className="mt-6">
        <a
          href={EVENTS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={button.primary}
          data-testid="events-link"
        >
          See our events
          <Icon name="external" />
        </a>
      </p>
      <AccountFoot />
    </HubFrame>
  )
}
