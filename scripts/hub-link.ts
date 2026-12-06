// The newsletter's hub button (`npm run newsletter-links`; README, Newsletter, 5): which address
// each subscriber's MailerLite field `hub_link` holds, so that the button signs them in or
// leads them to the right page (the vault's item "put personal hub links into the rally
// newsletter"). Whoever is in the hub gets the hub's plain address, never a personal link: a
// forwarded newsletter would sign its reader into the member's account.
import type { Standing } from '@/generated/prisma/client'
import { findSignInLink } from '@/data/sign-in-links'
import { inHub } from '@/data/rules'
import { env } from '@/lib/env'
import { directLinkPath, JOIN_URL } from '@/lib/links'
import { createSignInUrl, LINK_LIFETIME } from '@/lib/sign-in'

export const CATEGORIES = ['in_hub', 'volunteer', 'application', 'no_account'] as const
export type Category = (typeof CATEGORIES)[number]

export type Account = { id: string; standing: Standing; isAdmin: boolean }

/** How the links are made: the direct link whose invitation the volunteers' carry. */
export type Plan = {
  directLink: { id: string; token: string } | null
  /** What an invited address without an account gets: the website's signup, or the direct link. */
  inviteNoAccount: 'join' | 'direct'
}

/**
 * The first that fits: in the hub, or an admin; on the invite list and signed up, so that the
 * invitation lets them in; any other account, which applies (an `applied` one is a pending
 * application, which an invitation would let in past its review); no account.
 */
export function categorize(account: Account | undefined, invited: boolean): Category {
  if (!account) return 'no_account'
  if (account.isAdmin || inHub(account)) return 'in_hub'
  if (invited && account.standing === 'signed_up') return 'volunteer'
  return 'application'
}

/** The plain address of a category; null where it gets a personal link. */
function plainLink(category: Category, invited: boolean, plan: Plan): string | null {
  if (category === 'in_hub') return env.BETTER_AUTH_URL
  if (category !== 'no_account') return null
  return invited && plan.inviteNoAccount === 'direct' && plan.directLink
    ? env.BETTER_AUTH_URL + directLinkPath(plan.directLink.token)
    : JOIN_URL
}

/** Where a volunteer's link leads on to, and whose invitation it carries. */
function invitation(plan: Plan) {
  if (!plan.directLink) throw new Error('A volunteer link needs --direct-link.')
  return { next: directLinkPath(plan.directLink.token), id: plan.directLink.id }
}

/** The value of `hub_link`: a personal one is a new sign-in link, valid as the welcome's. */
export async function hubLink(
  category: Category,
  account: Account | undefined,
  invited: boolean,
  plan: Plan,
): Promise<string> {
  const plain = plainLink(category, invited, plan)
  if (plain !== null) return plain
  if (!account) throw new Error('A personal link needs an account.')
  if (category === 'application') return createSignInUrl(account.id, LINK_LIFETIME.welcome)
  const { next, id } = invitation(plan)
  return createSignInUrl(account.id, LINK_LIFETIME.welcome, next, id)
}

/**
 * Whether a value read back is the one of its category: the plain address, or a sign-in link
 * that signs in the account of the subscriber's address, with the invitation and the page after
 * it of a volunteer's link, or neither. Changes nothing.
 */
export async function fits(
  value: string | null | undefined,
  email: string,
  category: Category,
  invited: boolean,
  plan: Plan,
): Promise<boolean> {
  const plain = plainLink(category, invited, plan)
  if (plain !== null) return value === plain
  if (!value || !URL.canParse(value)) return false
  const url = new URL(value)
  const token = url.searchParams.get('token')
  if (url.origin + url.pathname !== `${env.BETTER_AUTH_URL}/sign-in/link` || !token) return false
  const wanted = category === 'volunteer' ? invitation(plan) : { next: null, id: null }
  if (url.searchParams.get('next') !== wanted.next) return false
  const link = await findSignInLink(token)
  return link?.email === email && link.directLinkId === wanted.id
}
