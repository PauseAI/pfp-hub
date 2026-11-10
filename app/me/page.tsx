import Link from 'next/link'
import { notFound } from 'next/navigation'
import { signOut } from '@/app/sign-in/actions'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { button, Crumb, quietAction } from '@/components/ui'
import { getProfile } from '@/data/profiles'
import { requireOnboarded } from '@/lib/session'

// Your profile (Spec 17), from your initials in the top bar: as others see it, with Edit.
// Signing out is here too.
export default async function OwnProfilePage() {
  const person = await requireOnboarded()
  const profile = await getProfile(person, person.id)
  if (!profile) notFound()

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <ProfileView profile={profile} own />
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t-2 border-ink pt-6">
        <Link href="/me/edit" className={button.primary} data-testid="edit-profile">
          Edit
        </Link>
        <form action={signOut}>
          <button className={`${quietAction} min-h-11`} data-testid="sign-out">
            Sign out
          </button>
        </form>
      </div>
    </HubFrame>
  )
}
