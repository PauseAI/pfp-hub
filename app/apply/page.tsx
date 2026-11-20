import { redirect } from 'next/navigation'
import { CheckBox, FormActions, FormCard, Note } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, PageHead, PrivacyLink } from '@/components/ui'
import { AccountFoot, ANSWERS_NOTICE, ApplicationFields, WhoSees } from '@/components/way-in'
import type { Person } from '@/data/people'
import { entersWithoutApplying, inHub } from '@/data/rules'
import { EVENTS_URL } from '@/lib/links'
import { hasAnswers } from '@/lib/profile'
import { requirePerson } from '@/lib/session'
import { sendAnswers } from './actions'

// The way in for whoever has signed up (the project ",create hub v2", Spec 6, 7; P 11, 12),
// where every page of the hub sends them: the application, and once it is sent the waiting
// page, each with Sign out and Delete account at its foot and nothing of the hub around it.
// Name and ZIP code came with the signup, so they are not asked again. Whoever was rejected
// finds the form filled in with what they sent. What was sent can be neither read nor changed
// while it waits. Whoever answered the onboarding of before v2 does not apply: `/join` asks
// them to complete their profile (Spec 11).
//
// For whoever is in the hub without the application's answers (Spec 8), the same questions
// are behind the callout on Projects, as "Tell us about yourself", until they are answered.
//
// Its head is Projects' (Spec 21.2): the title in ink, and above the application no red chip.
// In blue, beside the blue of the choices picked and of the line on who sees what, the page
// read as blue (Simon, 11-20); in ink below P's red "Welcome, <name>", a phone's first screen
// read as red. A form that comes back keeps the box to commit as it was sent (`committed`).
export default async function ApplyPage({ searchParams }: PageProps<'/apply'>) {
  const person = await requirePerson()
  const { error, committed } = await searchParams
  if (entersWithoutApplying(person)) redirect('/join')
  if (person.standing === 'applied') return <Waiting person={person} />
  const inside = inHub(person)
  if (inside && hasAnswers(person)) redirect('/')

  return (
    <HubFrame person={person} tab={inside ? 'projects' : undefined}>
      {inside && <Crumb href="/">Projects</Crumb>}
      {inside ? (
        <PageHead eyebrow="Your profile" title="Tell us about yourself" ink />
      ) : (
        <PageHead title="Apply to join" ink />
      )}
      <FormCard
        action={sendAnswers}
        notice={error ? ANSWERS_NOTICE : undefined}
        testId="application"
      >
        <ApplicationFields person={person} />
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
        <WhoSees answers="what you answer here, except on our events" />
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
      <PageHead eyebrow="Volunteer hub" title="Your application is in" />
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
