import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/lib/auth'

/**
 * Keeps sessions sliding (Spec 5: 90 days from the last visit). Reading a session that has
 * not been extended for a day extends it and re-issues its cookie; a page cannot set cookies
 * while it renders, so that happens here, before the page. Nothing here decides access:
 * pages and actions ask lib/session.ts themselves.
 */
export async function proxy(request: NextRequest) {
  const response = NextResponse.next()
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
