import Link from 'next/link'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { AboutField, HoursField, NameField, ZipField } from '@/components/profile'
import { button, Crumb, PageHead, PrivacyLink, quietAction } from '@/components/ui'
import { requireOnboarded } from '@/lib/session'
import { saveProfile } from '../actions'

// The form of your profile (Spec 17): what you may change of it.
export default async function EditProfilePage({ searchParams }: PageProps<'/me/edit'>) {
  const person = await requireOnboarded()
  const { error } = await searchParams

  return (
    <HubFrame person={person}>
      <Crumb href="/me">Your profile</Crumb>
      <PageHead eyebrow="Your profile" title="Edit" />
      <FormCard
        action={saveProfile}
        notice={error ? 'A name, a five-digit ZIP code and both answers are needed.' : undefined}
        testId="profile-form"
      >
        <NameField defaultValue={person.name} />
        <ZipField defaultValue={person.zip ?? ''} />
        <AboutField defaultValue={person.about ?? ''} />
        <HoursField defaultValue={person.hours} />
        <FormActions>
          <button className={button.primary} data-testid="save-profile">
            Save
          </button>
          <Link href="/me" className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <PrivacyLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
