import { redirect } from 'next/navigation'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { OnboardingFields } from '@/components/profile'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { pageAfterSignIn } from '@/lib/links'
import { isOnboarded, requirePerson } from '@/lib/session'
import { saveOnboarding } from './actions'

// The one screen of the first visit (Spec 6): four questions, all required, then the main page.
// Every other page sends here whoever has not given them (`requireOnboarded`), with itself as
// `next`: the page the answers then open in place of the main page. Whoever answered about
// themselves and their hours before the other two were asked, or required, is not asked again.
export default async function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
  const person = await requirePerson()
  const { error, next: asked } = await searchParams
  const next = pageAfterSignIn(asked)
  if (isOnboarded(person)) redirect(next)
  const first = firstNameOf(person.name)

  return (
    <HubFrame person={person}>
      <PageHead eyebrow="You’re signed in" title={first ? `Welcome, ${first}` : 'Welcome'} />
      <FormCard
        action={saveOnboarding}
        notice={error ? 'An answer to each question is needed.' : undefined}
        testId="onboarding-form"
      >
        <input type="hidden" name="next" value={next} />
        <OnboardingFields person={person} />
        <FormActions>
          <button className={button.primary} data-testid="onboarding-next">
            Next
          </button>
          <PrivacyLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
