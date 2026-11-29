import { cookies } from 'next/headers'
import { env } from './env'

// A team's invite link (data/rules.ts, rule 52; since 2026-11-29): what the browser of whoever
// opened it keeps of it, the team's address, in a cookie of its own, `group_invite`, so that
// they are offered the team once they are in the hub, also days later, after their application
// was accepted. One team at a time: the link opened last. It holds nothing of the person, and
// goes when they join the team, apply to it or say no, after 30 days at the latest.

const COOKIE = 'group_invite'

/** How long it is kept: as long as an application to the hub may well wait. */
const DAYS = 30

/** Keeps `slug`, the address of the team whose invite link was opened (a route handler's). */
export async function rememberGroupInvite(slug: string): Promise<void> {
  ;(await cookies()).set(COOKIE, slug, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 24 * 60 * 60,
  })
}

/** The address it keeps, if any. */
export async function groupInvite(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null
}

/** Forgets it (a server action's): "Not now" was pressed. */
export async function forgetGroupInvite(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}

/** Forgets it if it is `slug`'s (a server action's): that team was joined, or applied to. */
export async function forgetGroupInviteTo(slug: string): Promise<void> {
  if ((await groupInvite()) === slug) await forgetGroupInvite()
}
