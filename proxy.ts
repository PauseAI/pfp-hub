import { randomBytes } from 'node:crypto'
import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/lib/auth'
import { CSP_HEADER, isFilePage, policyOf } from '@/lib/csp'
import { ASKED_FOR, OPENED, rendersAgain } from '@/lib/links'

/**
 * Runs before every page, for what a page cannot do while it renders. Nothing here decides
 * access: pages and actions ask lib/session.ts themselves.
 *
 * 1. It tells the page which address was asked for: whoever has to sign in first is sent on
 *    to it afterwards (`requirePerson`), and of a page that is read, which path: that is
 *    noted as opened by whoever is signed in. Not of a form that is sent (a POST), of a file
 *    that a page frames, of a page that renders again where it stands (`rendersAgain`: a
 *    conversation does with every message), nor of a page that the browser fetches ahead,
 *    which never comes here (`config`).
 * 2. It makes the nonce of this page's Content-Security-Policy (lib/csp.ts) and sends the
 *    policy to the browser, and to Next, which puts the nonce on its own scripts. A file page
 *    (the comms strategy's file, which its page frames) gets a policy of its own, without a
 *    nonce.
 * 3. It keeps sessions sliding (Spec 5: 90 days from the last visit). Reading a session that
 *    has not been extended for a day extends it and re-issues its cookie.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const policy = policyOf(pathname, randomBytes(16).toString('base64'))
  const headers = new Headers(request.headers)
  const asked = pathname + request.nextUrl.search
  headers.set(ASKED_FOR, asked)
  // Next hands its own headers on to no proxy: that a script asks, the browser says.
  const fetched = request.headers.get('sec-fetch-dest') === 'empty'
  const again = rendersAgain(asked, request.headers.get('referer'), fetched)
  if (request.method === 'GET' && !isFilePage(pathname) && !again) headers.set(OPENED, pathname)
  else headers.delete(OPENED)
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
