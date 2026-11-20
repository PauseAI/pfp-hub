import { redirect } from 'next/navigation'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { AccountFoot, ANSWERS_NOTICE, ApplicationFields, WhoSees } from '@/components/way-in'
import { pageAfterSignIn } from '@/lib/links'
import { requirePerson } from '@/lib/session'
import { joinAsInvited, joinAsOnboarded } from './actions'

// The way in without an application, for whoever was in the hub of before v2 (the project
// ",create hub v2", Spec 11). Every page of the hub sends them here, with itself as `next`:
// the page says who will see what, and its button lets them in and leads on. Anybody else is
// led on by `/`.
//
// Whoever is invited (a lead had accepted them into a stream or a local group before the hub
// asked, or they lead one) has the one button. Whoever answered the onboarding of before v2
// needs no approval either, and completes their profile first: the application's questions,
// filled in with what they answered then, and the same button, which lets them in once every
// answer is there. Its head is the application's (Spec 21.6): the title in ink.
export default async function InvitedPage({ searchParams }: PageProps<'/join'>) {
  const person = await requirePerson()
  const { next: asked, error } = await searchParams
  const next = pageAfterSignIn(asked)

  if (person.standing === 'onboarded') {
    return (
      <HubFrame person={person}>
        <PageHead title="Complete your profile" ink />
        <FormCard
          action={joinAsOnboarded}
          notice={error ? ANSWERS_NOTICE : undefined}
          testId="complete-profile"
        >
          <input type="hidden" name="next" value={next} />
          <ApplicationFields person={person} />
          <WhoSees answers="what you answer here, except on our events" />
          <FormActions>
            <button className={button.primary} data-testid="join-hub">
              Join the volunteer hub
            </button>
            <PrivacyLink />
          </FormActions>
        </FormCard>
        <AccountFoot />
      </HubFrame>
    )
  }
  if (person.standing !== 'invited') redirect('/')

  return (
    <HubFrame person={person}>
      <PageHead eyebrow="You’re invited" title="Join the volunteer hub" />
      <form action={joinAsInvited} className="flex flex-col items-start gap-5" data-testid="join">
        <input type="hidden" name="next" value={next} />
        <WhoSees answers="what your profile says about you" />
        <button className={button.primary} data-testid="join-hub">
          Join the volunteer hub
        </button>
      </form>
      <AccountFoot />
    </HubFrame>
  )
}
