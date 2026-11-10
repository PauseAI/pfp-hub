import { notFound, redirect } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { Crumb } from '@/components/ui'
import { getProfile } from '@/data/profiles'
import { requireOnboarded } from '@/lib/session'

// Somebody's profile (Spec 17), from their name on a page: view only. Whose profile a person
// may open is the data-access module's rule 6; any other is not found.
export default async function ProfilePage({ params }: PageProps<'/p/[id]'>) {
  const person = await requireOnboarded()
  const { id } = await params
  if (id === person.id) redirect('/me')
  const profile = await getProfile(person, id)
  if (!profile) notFound()

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <ProfileView profile={profile} own={false} />
    </HubFrame>
  )
}
