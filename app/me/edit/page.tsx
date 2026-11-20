import Link from 'next/link'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { NameField, ZipField } from '@/components/profile'
import { button, Crumb, PageHead, PrivacyLink, quietAction } from '@/components/ui'
import { ApplicationFields } from '@/components/way-in'
import { requireInHub } from '@/lib/session'
import { saveProfile } from '../actions'

// The form of your profile (P 20), behind Edit: your name and ZIP code, and what the
// application asked that you may change later: about you, why, the interests with "Something
// else", the experience and the hours a week. Not whether you have been to an event, which was
// for whoever reviewed it.
export default async function EditProfilePage({ searchParams }: PageProps<'/me/edit'>) {
  const person = await requireInHub()
  const { error } = await searchParams

  return (
    <HubFrame person={person}>
      <Crumb href="/me">Your profile</Crumb>
      <PageHead eyebrow="Your profile" title="Edit" />
      <FormCard
        action={saveProfile}
        notice={
          error
            ? 'Answer each question, and pick at least one thing you’d like to help with.'
            : undefined
        }
        testId="profile-form"
      >
        <NameField defaultValue={person.name} />
        <ZipField defaultValue={person.zip ?? ''} />
        <ApplicationFields person={person} events={false} />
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
