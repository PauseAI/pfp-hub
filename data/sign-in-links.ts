import { createHash, randomBytes } from 'node:crypto'
import { leadsToDeletion } from '@/lib/links'
import { enterByInvitation, findOpenLink } from './direct-links'
import { turnedAway } from './hub'
import { prisma } from './prisma'

// A used or expired link stays this long, so that opening it can still offer a fresh one.
const KEEP_MS = 30 * 24 * 60 * 60 * 1000

// Only the hash is stored: reading the table gives nobody a way in.
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * A new single-use token for this person; it goes into the link and is not stored.
 * `directLinkId` makes it carry that direct link's invitation (Spec 8): signing in with it
 * lets the person into the hub, and into the project the direct link leads to.
 */
export async function createSignInToken(
  userId: string,
  lifetimeMs: number,
  directLinkId?: string,
): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  await prisma.signInLink.deleteMany({ where: { expiresAt: { lt: new Date(now - KEEP_MS) } } })
  await prisma.signInLink.create({
    data: { tokenHash: hash(token), userId, expiresAt: new Date(now + lifetimeMs), directLinkId },
  })
  return token
}

export type SignInLinkState = {
  status: 'valid' | 'used' | 'expired'
  /** Whom it signs in. */
  userId: string
  email: string
  /** Its landing is the application (the project ",create hub v2", Spec 6; app/sign-in/link). */
  applies: boolean
  /** The direct link whose invitation it carries, if any. */
  directLinkId: string | null
}

// A direct link's page (lib/links.ts, `directLinkPath`), with its secret: `next` is a page of
// the hub (`pageAfterSignIn`), whose addresses escape nothing.
const DIRECT_LINK_PAGE = /^\/join\/([\w-]+)$/

/**
 * What a link's landing page shows; null for a token that was never issued. Changes nothing.
 * `next` is the page it leads on to: for whoever has signed up, the application, as
 * every page behind acceptance is, but for their account's deletion and a direct link's page,
 * which has its own button or says that it has ended, unless the link turns them away (rule
 * 25). A link that carries a direct link's invitation leads on to that link's page.
 */
export async function findSignInLink(token: string, next = '/'): Promise<SignInLinkState | null> {
  const link = await prisma.signInLink.findUnique({
    where: { tokenHash: hash(token) },
    select: {
      usedAt: true,
      expiresAt: true,
      directLinkId: true,
      user: { select: { id: true, email: true, standing: true } },
    },
  })
  if (!link) return null
  const status = link.usedAt ? 'used' : link.expiresAt <= new Date() ? 'expired' : 'valid'
  const secret = DIRECT_LINK_PAGE.exec(next.split('?')[0])?.[1]
  const applies =
    link.user.standing === 'signed_up' &&
    !leadsToDeletion(next) &&
    (!secret ||
      ((await findOpenLink(secret)) !== null &&
        (await prisma.user.count({ where: { id: link.user.id, ...turnedAway() } })) > 0))
  return {
    status,
    userId: link.user.id,
    email: link.user.email,
    applies,
    directLinkId: link.directLinkId,
  }
}

/**
 * Uses the link up: the id of the person it signs in, or null if it is unknown, expired or
 * already used. One statement decides, so of two requests with the same token one wins.
 * Having followed the emailed link proves the address is theirs; a link that carries a direct
 * link's invitation lets them into the hub with that, and into the project it leads to, while
 * the direct link lets people in (rules 25 and 49). Its button leads on to the direct link's
 * page, which brings their Discord roles up to date (app/join/[token]/page.tsx).
 */
export async function redeemSignInToken(token: string): Promise<string | null> {
  const tokenHash = hash(token)
  const now = new Date()
  const redeemed = await prisma.signInLink.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  if (redeemed.count !== 1) return null
  const { userId, directLinkId } = await prisma.signInLink.findUniqueOrThrow({
    where: { tokenHash },
    select: { userId: true, directLinkId: true },
  })
  await prisma.user.updateMany({
    where: { id: userId, emailVerified: false },
    data: { emailVerified: true },
  })
  if (directLinkId) await enterByInvitation(userId, directLinkId)
  return userId
}
