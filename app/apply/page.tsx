import { redirect } from 'next/navigation'
import { CheckBox, FormActions, FormCard, Note } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Crumb } from '@/components/crumb'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { AccountFoot, AgreementFields, ApplicationFields, WhoSees } from '@/components/way-in'
import type { Person } from '@/data/people'
import { entersWithoutApplying, inHub, isAdmin } from '@/data/rules'
import { UNSIGNED } from '@/lib/agreement'
import { keptFor } from '@/lib/kept'
import { EVENTS_URL } from '@/lib/links'
import { answersNotice, hasProfile } from '@/lib/profile'
import { requirePerson } from '@/lib/session'
import { sendAnswers, updateAnswers } from './actions'

// The way in for whoever has signed up (the project ",create hub v2", Spec 6, 7; P 11, 12),
// where every page of the hub sends them: the application, and once it is sent the waiting
// page, each with Sign out and Delete account at its foot and nothing of the hub around it.
// Name and ZIP code came with the signup, so they are not asked again. Whoever was rejected
// finds the form filled in with what they sent. What was sent can be neither read nor changed
// while it waits. Whoever is invited does not apply: `/join` lets them in (Spec 11).
//
// For whoever is in the hub without the answers their profile shows (Spec 8; `hasProfile`),
// the same questions but the one on events and how they heard about us are behind the callout
// on Projects, as "Tell us about yourself", until they are answered (since 2026-11-29: before,
// the one on events too).
//
// The application ends with the volunteer agreement, which whoever applies signs with it (rule
// 66; `AgreementFields`). A form that comes back keeps the box to commit as it was sent
// (`committed`), and the agreement's fields (`kept`), and its notice names what is missing of
// how they heard about us where that alone is (`answersNotice`), or the signature (`unsigned`).
//
// Whoever is in the hub with their answers, and every admin, finds here the application as
// applicants see it, filled in with their own answers, below "You’re already in the hub, so
// this form updates your profile.": without the box to commit, and "Update profile" in place of
// Apply, which saves every answer it shows as their profile (`updateAnswers`; since 2026-12-01,
// Simon's word in the vault's item "add how did you hear about us after signup": the day
// before, it sent nothing, and before that they were led to Projects). One that lacks an answer
// comes back as it was sent, with why (`?kept=`, lib/kept.ts). Admins open it from "The
// application form" on Applications.
export default async function ApplyPage({ searchParams }: PageProps<'/apply'>) {
  const person = await requirePerson()
  const { error, committed, unsigned, kept: keptId } = await searchParams
  if (entersWithoutApplying(person)) redirect('/join')
  if (person.standing === 'applied') return <Waiting person={person} />
  const inside = inHub(person)
  const admin = isAdmin(person)
  const updating = inside && (admin || hasProfile(person))
  const answering = inside && !updating
  const kept = updating ? keptFor(person, keptId) : null
  // What came back of the volunteer agreement's fields, of an application (`sendAnswers`).
  const signing = inside ? null : keptFor(person, keptId)

  return (
    <HubFrame person={person} tab={inside ? 'projects' : undefined}>
      {inside &&
        (updating && admin ? (
          <Crumb href="/applications">Applications</Crumb>
        ) : (
          <Crumb href="/">Projects</Crumb>
        ))}
      <PageHead title={answering ? 'Tell us about yourself' : 'Apply to join'} />
      {updating && (
        <p
          role="status"
          className="mb-6 border-l-4 border-blue pl-3 font-bold"
          data-testid="in-hub"
        >
          You’re already in the hub, so this form updates your profile.
        </p>
      )}
      <FormCard
        action={updating ? updateAnswers : sendAnswers}
        notice={
          error && !updating ? (unsigned ? UNSIGNED : answersNotice(person, !inside)) : undefined
        }
        kept={kept}
        testId="application"
      >
        <ApplicationFields person={person} application={!answering} kept={kept} />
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
        {!inside && <AgreementFields kept={signing} />}
        <WhoSees
          answers={
            answering
              ? 'what you answer here'
              : 'your answers here, except how you heard about us and whether you’ve been to our events'
          }
        />
        <FormActions>
          {updating ? (
            <button className={button.primary} data-testid="update-profile">
              Update profile
            </button>
          ) : (
            <button className={button.primary} data-testid="apply">
              {inside ? 'Save' : 'Apply'}
            </button>
          )}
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
