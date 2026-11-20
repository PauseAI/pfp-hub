import Link from 'next/link'
import { notFound } from 'next/navigation'
import { signOut } from '@/app/sign-in/actions'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from '@/components/discord'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { button, quietAction } from '@/components/ui'
import { canConnectDiscord } from '@/data/discord'
import { getProfile } from '@/data/profiles'
import { hubToday } from '@/lib/days'
import { discordOn } from '@/lib/discord'
import { requireInHub } from '@/lib/session'

// Your profile (the project ",create hub v2", Spec 16; P 20), from your initials in the top
// bar: as others see it, with your teams and the applications to teams that wait, and Edit.
// Whoever has not connected Discord gets "Connect Discord" here (rule 15: everyone in the hub
// may); once connected, the profile shows the Discord name. Signing out is here as well, and
// the way to delete your account (rule 20).
export default async function OwnProfilePage({ searchParams }: PageProps<'/me'>) {
  const person = await requireInHub()
  const profile = await getProfile(person, person.id)
  if (!profile) notFound()
  const connects = discordOn() && person.discordUserId === null && canConnectDiscord(person)

  return (
    <HubFrame person={person}>
      <ProfileView
        profile={profile}
        own
        miles={null}
        today={hubToday()}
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
