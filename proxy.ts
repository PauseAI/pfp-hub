import { randomBytes } from 'node:crypto'
import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/lib/auth'
import { BACK_COOKIE, BACK_HEADER, backTarget, readTrail, walk, writeTrail } from '@/lib/back'
import { CSP_HEADER, isFilePage, policyOf } from '@/lib/csp'
import { env } from '@/lib/env'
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
 * 4. It keeps the way back (lib/back.ts) in its cookie, and names the page's for its render,
 *    which the link above the page's head leads to (components/crumb.tsx).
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
  const kept = readTrail(request.cookies.get(BACK_COOKIE)?.value)
  // Next asks itself for the page a server action led to, with the headers of the action and of
  // its answer, which names that page (`x-action-redirect`): a browser never sends that one.
  const followsAction = request.headers.has('x-action-redirect')
  const { trail, back } = walk(kept, {
    method: request.method,
    path: pathname,
    ...cameFrom(request, followsAction),
    again,
    followsAction,
    document: !fetched,
    now: Date.now(),
  })
  if (back) headers.set(BACK_HEADER, back)
  else headers.delete(BACK_HEADER)
  headers.set('content-security-policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set(CSP_HEADER, policy)
  const value = writeTrail(trail)
  if (value !== writeTrail(kept)) {
    response.cookies.set(BACK_COOKIE, value, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: 'lax',
      path: '/',
    })
  }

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

/**
 * Where a request comes from, of its `Referer`: a page of this hub (`backTarget`), or null; and
 * whether it comes from outside the hub: another site, an email, an address typed or a bookmark
 * (`Sec-Fetch-Site`), or a page of the hub that is none to go back to (signing in, a direct
 * link). Next's own request for the page an action led to keeps the action's `Referer`, whatever
 * address Next asks it at.
 */
function cameFrom(request: NextRequest, followsAction: boolean) {
  const referer = request.headers.get('referer')
  if (!referer || !URL.canParse(referer)) {
    return { from: null, outside: request.headers.get('sec-fetch-site') !== 'same-origin' }
  }
  const url = new URL(referer)
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')]
  const ours = followsAction || hosts.includes(url.host)
  const from = ours ? backTarget(url.pathname + url.search) : null
  return { from, outside: !from }
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
}
