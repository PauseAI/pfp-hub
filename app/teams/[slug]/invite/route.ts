import { redirect } from 'next/navigation'
import { rememberGroupInvite } from '@/lib/group-invite'
import { groupInvitePath, groupPath, withNext } from '@/lib/links'
import { isSlug } from '@/lib/manage'
import { currentPerson } from '@/lib/session'

// A local group's invite link, /teams/<slug>/invite (rule 52; since 2026-11-29), which its
// members copy from "Invite people" on its page. It lets nobody into the hub, which a direct
// link does (/join/<token>): it keeps the group's address in the browser (lib/group-invite.ts)
// and leads on to the group's page, where whoever is in the hub is offered it below the top bar
// (`GroupInviteBar` in components/hub-frame.tsx), and whoever is not goes their way in as from
// any page, to be offered it once they are in. Whoever is signed out signs in first, and comes
// back here, so that the browser they signed in with keeps it too. Nothing is looked up: an
// address that is no group's is kept all the same, and offers nothing.
export async function GET(_request: Request, { params }: RouteContext<'/teams/[slug]/invite'>) {
  const { slug } = await params
  if (!isSlug(slug)) redirect('/teams')
  await rememberGroupInvite(slug)
  if (!(await currentPerson())) redirect(withNext('/sign-in', groupInvitePath({ slug })))
  redirect(groupPath({ kind: 'local_group', slug }))
}
