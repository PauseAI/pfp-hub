import { redirect } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { button, PageHead } from '@/components/ui'
import { AccountFoot, WhoSees } from '@/components/way-in'
import { pageAfterSignIn } from '@/lib/links'
import { requirePerson } from '@/lib/session'
import { joinAsInvited } from './actions'

// The way in without an application, for whoever is invited (the project ",create hub v2",
// Spec 11: a lead had accepted them into a stream or a local group before the hub asked, or
// they lead one). Every page of the hub sends them here, with itself as `next`: the page says
// who will see what, and its one button lets them in and leads on. Anybody else is led on by
// `/`. Until 2026-11-29 whoever answered the onboarding of before v2 completed their profile
// here first ("Complete your profile"); nobody is left who did.
export default async function InvitedPage({ searchParams }: PageProps<'/join'>) {
  const person = await requirePerson()
  const { next: asked } = await searchParams
  const next = pageAfterSignIn(asked)

  if (person.standing !== 'invited') redirect('/')

  return (
    <HubFrame person={person}>
      <PageHead title="Join the volunteer hub" />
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
