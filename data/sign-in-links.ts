import { createHash, randomBytes } from 'node:crypto'
import { prisma } from './prisma'

// A used or expired link stays this long, so that opening it can still offer a fresh one.
const KEEP_MS = 30 * 24 * 60 * 60 * 1000

// Only the hash is stored: reading the table gives nobody a way in.
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** A new single-use token for this person; it goes into the link and is not stored. */
export async function createSignInToken(userId: string, lifetimeMs: number): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  await prisma.signInLink.deleteMany({ where: { expiresAt: { lt: new Date(now - KEEP_MS) } } })
  await prisma.signInLink.create({
    data: { tokenHash: hash(token), userId, expiresAt: new Date(now + lifetimeMs) },
  })
  return token
}

export type SignInLinkState = { status: 'valid' | 'used' | 'expired'; email: string }

/** What a link's landing page shows; null for a token that was never issued. Changes nothing. */
export async function findSignInLink(token: string): Promise<SignInLinkState | null> {
  const link = await prisma.signInLink.findUnique({
    where: { tokenHash: hash(token) },
    select: { usedAt: true, expiresAt: true, user: { select: { email: true } } },
  })
  if (!link) return null
  const status = link.usedAt ? 'used' : link.expiresAt <= new Date() ? 'expired' : 'valid'
  return { status, email: link.user.email }
}

/**
 * Uses the link up: the id of the person it signs in, or null if it is unknown, expired or
 * already used. One statement decides, so of two requests with the same token one wins.
 * Having followed the emailed link proves the address is theirs.
 */
export async function redeemSignInToken(token: string): Promise<string | null> {
  const tokenHash = hash(token)
  const now = new Date()
  const redeemed = await prisma.signInLink.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  })
  if (redeemed.count !== 1) return null
  const { userId } = await prisma.signInLink.findUniqueOrThrow({
    where: { tokenHash },
    select: { userId: true },
  })
  await prisma.user.updateMany({
    where: { id: userId, emailVerified: false },
    data: { emailVerified: true },
  })
  return userId
}
