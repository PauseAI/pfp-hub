import Link from 'next/link'
import { notFound } from 'next/navigation'
import { signOut } from '@/app/sign-in/actions'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from '@/components/discord'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { button, Crumb, quietAction } from '@/components/ui'
import { canConnectDiscord } from '@/data/discord'
import { getProfile } from '@/data/profiles'
import { discordOn } from '@/lib/discord'
import { requireOnboarded } from '@/lib/session'

// Your profile (Spec 17), from your initials in the top bar: as others see it, with Edit.
// Whoever may connect Discord (rule 15) and has not gets "Connect Discord" here too; once
// connected, the profile shows the Discord name. Signing out is here as well, and the way to
// delete your account (rule 20).
export default async function OwnProfilePage({ searchParams }: PageProps<'/me'>) {
  const person = await requireOnboarded()
  const profile = await getProfile(person, person.id)
  if (!profile) notFound()
  const connects = discordOn() && person.discordUserId === null && (await canConnectDiscord(person))

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <ProfileView
        profile={profile}
        own
        action={connects && <ConnectDiscord back="/me" />}
        notice={
          <>
            {connects && <DiscordConsent />}
            <DiscordNotice status={(await searchParams).discord} />
          </>
        }
      />
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t-2 border-ink pt-6">
        <Link href="/me/edit" className={button.primary} data-testid="edit-profile">
          Edit
        </Link>
        <form action={signOut}>
          <button className={`${quietAction} min-h-11`} data-testid="sign-out">
            Sign out
          </button>
        </form>
        <Link href="/me/delete" className={`${quietAction} ml-auto`} data-testid="delete-account">
          Delete account
        </Link>
      </div>
    </HubFrame>
  )
}
