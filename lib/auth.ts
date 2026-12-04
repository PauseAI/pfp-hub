import { betterAuth, type BetterAuthPlugin } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { nextCookies } from 'better-auth/next-js'
import { z } from 'zod'
import { prisma } from '@/data/prisma'
import { redeemSignInToken } from '@/data/sign-in-links'
import { env } from './env'

const DAY = 24 * 60 * 60

/**
 * Signing in with one of the hub's own links (Spec 5): the links are ours
 * (data/sign-in-links.ts), the session they open is Better Auth's. `userId` is whom the link
 * signed in, null where it signed in nobody.
 */
const signInLinks = () =>
  ({
    id: 'sign-in-links',
    endpoints: {
      redeemSignInLink: createAuthEndpoint(
        '/sign-in/link',
        // SERVER_ONLY: callable as `auth().api.redeemSignInLink`, never routed over HTTP.
        { method: 'POST', body: z.object({ token: z.string() }), metadata: { SERVER_ONLY: true } },
        async (ctx) => {
          const userId = await redeemSignInToken(ctx.body.token)
          const user = userId ? await ctx.context.internalAdapter.findUserById(userId) : null
          if (!user) return ctx.json({ userId: null })
          const session = await ctx.context.internalAdapter.createSession(user.id)
          await setSessionCookie(ctx, { session, user })
          return ctx.json({ userId: user.id })
        },
      ),
    },
  }) satisfies BetterAuthPlugin

function createAuth() {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    // Ids come from the schema's defaults, as for the hub's own tables.
    advanced: { database: { generateId: false } },
    // 90 days from the last visit: proxy.ts extends a session used after a day or more.
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    // nextCookies has to come last: it writes the cookies the other plugins set.
    plugins: [signInLinks(), nextCookies()],
  })
}

let instance: ReturnType<typeof createAuth> | undefined

/**
 * Better Auth, which keeps the session: an httpOnly cookie and a row in `sessions`. The hub
 * serves none of Better Auth's HTTP routes; server code calls `auth().api`. Built on first
 * use, so that importing this file (as `next build` does) needs no environment.
 */
export function auth() {
  return (instance ??= createAuth())
}
