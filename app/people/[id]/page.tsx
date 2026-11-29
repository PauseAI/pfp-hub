import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { inkLink } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { ProfileView } from '@/components/profile'
import { button, Crumb, quietAction } from '@/components/ui'
import { canTakeOut } from '@/data/hub'
import { getProfile, type Outside } from '@/data/profiles'
import { hubToday } from '@/lib/days'
import { requireInHub } from '@/lib/session'
import { milesBetween } from '@/lib/zip'
import { takeOutOfHub } from './actions'

// Somebody's profile (the project ",create hub v2", Spec 16; P 20), from People or their name
// on a page: view only, with the miles from you, under the tab People. Whose profile a person
// may open is the data-access module's rule 6; any other is not found. For admins it shows the
// email address, where somebody outside the hub stands (on no list but the admins' of what
// waits, they are found nowhere else), and has "Take out of the hub" at its foot (Spec 10;
// rule 27), which opens the button that does it: not on an admin's or a lead's profile.
export default async function ProfilePage({ params, searchParams }: PageProps<'/people/[id]'>) {
  const person = await requireInHub()
  const { id } = await params
  if (id === person.id) redirect('/me')
  const profile = await getProfile(person, id)
  if (!profile) notFound()
  const { out } = await searchParams
  const miles = person.zip && profile.zip ? milesBetween(person.zip, profile.zip) : null

  return (
    <HubFrame person={person} tab="people">
      <Crumb href="/people">People</Crumb>
      <ProfileView
        profile={profile}
        own={false}
        miles={miles}
        today={hubToday()}
        notice={
          out ? (
            <p
              role="status"
              className="mt-4 border-l-4 border-line-strong pl-3 font-bold"
              data-testid="taken-out"
            >
              Taken out of the hub.
            </p>
          ) : (
            profile.outside && (
              <p className="mt-4 border-l-4 border-line-strong pl-3" data-testid="outside">
                <span className="font-bold">Not in the hub.</span> {OUTSIDE[profile.outside]}
              </p>
            )
          )
        }
      />
      {(await canTakeOut(person, id)) && (
        <details className="mt-12" data-testid="take-out">
          <summary className={quietAction}>Take out of the hub</summary>
          <form action={takeOutOfHub} className="mt-3">
            <input type="hidden" name="person" value={id} />
            <button className={button.danger} data-testid="take-out-confirm">
              Take {profile.name} out of the hub
            </button>
          </form>
        </details>
      )}
    </HubFrame>
  )
}

/**
 * What an admin reads on the profile of somebody outside the hub, after "Not in the hub.": what
 * lets them in (Spec 6 to 11). Whoever answered the onboarding of before v2, or is invited,
 * needs nobody to approve them: they are in once they come back (rules 24 and 50).
 */
const OUTSIDE: Record<Outside, ReactNode> = {
  onboarded:
    'They answered the onboarding before the hub took applications, and get in once they sign in and complete their profile, without approval.',
  invited: 'They’re invited, and get in once they sign in and accept, without approval.',
  applied: (
    <>
      Their application waits in{' '}
      <Link href="/applications" className={inkLink}>
        Applications
      </Link>
      .
    </>
  ),
  signed_up: 'No application of theirs waits.',
}
