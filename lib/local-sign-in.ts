import { cookies } from 'next/headers'

/**
 * `npm run local` only (README, Run it locally, 1): whom the hub signs in a visitor without a
 * session as, so that a page opened in any browser shows the hub at once, with no link to open
 * first. scripts/local.ts sets `LOCAL_SIGN_IN_AS` to the seed's admin unless it names another
 * seeded person, or `off`. Inert anywhere else by construction: it needs a server that is not
 * production, that variable, and the hub on this machine.
 */
export function localSignInAs(
  environment: Record<string, string | undefined> = process.env,
): string | null {
  const as = environment.LOCAL_SIGN_IN_AS
  if (!as || as === 'off' || environment.NODE_ENV === 'production') return null
  try {
    const { hostname } = new URL(environment.BETTER_AUTH_URL ?? '')
    return hostname === 'localhost' || hostname === '127.0.0.1' ? as : null
  } catch {
    return null
  }
}

/**
 * A browser with this cookie set to `off` stays signed out: the walkthrough's, which checks those
 * pages. A cookie, not a header, so that it goes to the hub alone (a header would go to Google
 * Fonts too, from the comms strategy's file, and fail its CORS).
 */
export const LOCAL_SIGN_IN_OPT_OUT = 'local-sign-in'

/** Whether the sign-in page signs this request in at once, as `localSignInAs()`. */
export async function signsInLocally(): Promise<boolean> {
  return localSignInAs() !== null && (await cookies()).get(LOCAL_SIGN_IN_OPT_OUT)?.value !== 'off'
}
