import { randomBytes } from 'node:crypto'
import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/lib/auth'
import { CSP_HEADER, policyOf } from '@/lib/csp'
import { ASKED_FOR } from '@/lib/links'

/**
 * Runs before every page, for what a page cannot do while it renders. Nothing here decides
 * access: pages and actions ask lib/session.ts themselves.
 *
 * 1. It tells the page which address was asked for: whoever has to sign in first is sent on
 *    to it afterwards (`requirePerson`).
 * 2. It makes the nonce of this page's Content-Security-Policy (lib/csp.ts) and sends the
 *    policy to the browser, and to Next, which puts the nonce on its own scripts. A file page
 *    (the comms strategy's file, which its page frames) gets a policy of its own, without a
 *    nonce.
 * 3. It keeps sessions sliding (Spec 5: 90 days from the last visit). Reading a session that
 *    has not been extended for a day extends it and re-issues its cookie.
 */
export async function proxy(request: NextRequest) {
  const policy = policyOf(request.nextUrl.pathname, randomBytes(16).toString('base64'))
  const headers = new Headers(request.headers)
  headers.set(ASKED_FOR, request.nextUrl.pathname + request.nextUrl.search)
  headers.set('content-security-policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set(CSP_HEADER, policy)

  if (!getSessionCookie(request)) return response
  try {
    const { headers } = await auth().api.getSession({
      headers: new Headers({ cookie: request.headers.get('cookie') ?? '' }),
      returnHeaders: true,
    })
    for (const cookie of headers.getSetCookie()) response.headers.append('set-cookie', cookie)
  } catch (error) {
    console.error('[session] could not extend the session', error)
  }
  return response
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
}
