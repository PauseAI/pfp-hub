import { randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { canConnectDiscord } from '@/data/discord'
import { authorizeUrl, connectDiscord, discordOn } from './discord'
import { env } from './env'
import { withNext } from './links'
import { currentPerson } from './session'

// "Connect Discord" (Spec 17): two route handlers, `/api/discord/connect` and its callback,
// for whoever may connect (rule 15, `canConnectDiscord`: everyone in the hub, nobody else),
// from a group's page or their profile.
// Discord only links an account to whoever is signed in: it signs nobody in. The state
// in a short-lived httpOnly cookie ties the callback to the browser that started it.

const COOKIE = 'discord_state'
const STATE_SECONDS = 600

/**
 * Where the person goes back to: the page of a project or of one of its steps (the step whose
 * action is "Connect Discord"), a team's page, their profile, or the main page.
 */
export function backPath(value: string | null | undefined): string {
  const page = /^\/(?:me|teams\/[a-z0-9-]{1,80}|projects\/[a-z0-9-]{1,80}(?:\/[1-9]\d{0,3})?)$/
  return value && page.test(value) ? value : '/'
}

const withStatus = (back: string, status: string) => `${back}?discord=${status}`

/** GET /api/discord/connect?back=<page>: on to Discord's consent screen. */
export async function startConnect(request: Request): Promise<never> {
  const back = backPath(new URL(request.url).searchParams.get('back'))
  const person = await currentPerson()
  if (!person) redirect(withNext('/sign-in', back))
  if (!discordOn() || !canConnectDiscord(person)) redirect(back)
  const state = randomBytes(24).toString('base64url')
  ;(await cookies()).set(COOKIE, `${state}.${back}`, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/api/discord',
    maxAge: STATE_SECONDS,
  })
  redirect(authorizeUrl(state))
}

/** GET /api/discord/callback: Discord sends the person back here, with a code or an error. */
export async function finishConnect(request: Request): Promise<never> {
  const query = new URL(request.url).searchParams
  const jar = await cookies()
  const [state = '', back = '/'] = (jar.get(COOKIE)?.value ?? '').split('.', 2)
  jar.delete({ name: COOKIE, path: '/api/discord' })
  const given = Buffer.from(query.get('state') ?? '')
  const expected = Buffer.from(state)
  const sameState =
    state !== '' && given.length === expected.length && timingSafeEqual(given, expected)
  const person = await currentPerson()
  if (!person) redirect(withNext('/sign-in', backPath(back)))
  const code = query.get('code')
  // Cancelled on Discord's screen, or a callback this browser did not start: back, unchanged.
  if (!sameState || !code) redirect(backPath(back))
  if (!canConnectDiscord(person)) redirect(backPath(back))
  let outcome: string
  try {
    outcome = await connectDiscord(person, code)
  } catch (error) {
    console.error('[discord] connecting failed', error)
    outcome = 'failed'
  }
  redirect(withStatus(backPath(back), outcome))
}
