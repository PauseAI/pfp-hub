import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { getPerson, type Person } from '@/data/people'
import { auth } from './auth'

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

/** The signed-in person; sends everyone else to the sign-in page. */
export async function requirePerson(): Promise<Person> {
  const person = await currentPerson()
  if (!person) redirect('/sign-in')
  return person
}
