import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { getPerson, type Person } from '@/data/people'
import { auth } from './auth'
import { ASKED_FOR, withNext } from './links'

/** The request's cookies and nothing else: all Better Auth needs to find the session. */
export async function sessionHeaders(): Promise<Headers> {
  const cookie = (await headers()).get('cookie')
  return new Headers(cookie ? { cookie } : undefined)
}

/**
 * The signed-in person, or null. Read once per request; never extends the session, which is
 * proxy.ts's job.
 */
export const currentPerson = cache(async (): Promise<Person | null> => {
  const headers = await sessionHeaders()
  const session = await auth().api.getSession({ headers, query: { disableRefresh: true } })
  return session ? getPerson(session.user.id) : null
})

/**
 * `path`, carrying the page this request asked for (proxy.ts names it): where the person goes
 * on to once `path` is done with (`withNext` takes nothing but a page of the hub).
 */
async function thenBack(path: string): Promise<string> {
  return withNext(path, (await headers()).get(ASKED_FOR))
}

/**
 * The signed-in person; sends everyone else to the sign-in page, which leads back to the page
 * they asked for.
 */
export async function requirePerson(): Promise<Person> {
  const person = await currentPerson()
  if (!person) redirect(await thenBack('/sign-in'))
  return person
}

/**
 * The signed-in person once they have answered the onboarding's questions about themselves
 * and their hours (Spec 6; the other two count for nothing here: they were optional until
 * 2026-11-15, and whoever onboarded before may have left them empty): what
 * every page of the hub starts with. Whoever has not is sent to answer them first, and from
 * there on to the page they asked for.
 */
export async function requireOnboarded(): Promise<Person> {
  const person = await requirePerson()
  if (!isOnboarded(person)) redirect(await thenBack('/welcome'))
  return person
}

export function isOnboarded(person: Person): boolean {
  return Boolean(person.about?.trim()) && person.hours !== null
}
