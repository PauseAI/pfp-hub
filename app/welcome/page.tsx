import { redirect } from 'next/navigation'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { AboutField, HoursField } from '@/components/profile'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { isOnboarded, requirePerson } from '@/lib/session'
import { saveOnboarding } from './actions'

// The one screen of the first visit (Spec 6): two answers, both required, then the main page.
// Every other page sends here whoever has not given them (`requireOnboarded`).
export default async function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
  const person = await requirePerson()
  if (isOnboarded(person)) redirect('/')
  const { error } = await searchParams
  const first = firstNameOf(person.name)

  return (
    <HubFrame person={person}>
      <PageHead eyebrow="You’re signed in" title={first ? `Welcome, ${first}` : 'Welcome'} />
      <FormCard
        action={saveOnboarding}
        notice={error ? 'Both answers are needed.' : undefined}
        testId="onboarding-form"
      >
        <AboutField defaultValue={person.about ?? ''} />
        <HoursField defaultValue={person.hours} />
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
