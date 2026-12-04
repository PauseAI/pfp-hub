import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { cache } from 'react'
import { getPerson, markActive, noteOpened, type Person } from '@/data/people'
import { entersWithoutApplying, hasSigned, inHub } from '@/data/rules'
import { AGREEMENT_PATH } from './agreement'
import { auth } from './auth'
import { dayOfDate, hubToday } from './days'
import { ASKED_FOR, OPENED, withNext } from './links'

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
 * Notes the page that this request reads as opened by the person (`noteOpened`): once a
 * request, and after its response, so that no page waits for it. proxy.ts names the page, of a
 * page that is read alone: nothing is noted of a form that is sent, nor of a page that the
 * browser fetches ahead.
 */
const opens = cache(async (person: Person): Promise<void> => {
  const path = (await headers()).get(OPENED)
  if (path) after(() => noteOpened(person, path))
})

/**
 * The signed-in person; sends everyone else to the sign-in page, which leads back to the page
 * they asked for. Notes the page they open (`opens`).
 */
export async function requirePerson(): Promise<Person> {
  const person = await currentPerson()
  if (!person) redirect(await thenBack('/sign-in'))
  await opens(person)
  return person
}

/**
 * The signed-in person, who is in the hub, a trial member or a member (the project ",create
 * hub v2", Spec 6): what every page behind acceptance starts with. Everybody else is sent to
 * their way in: whoever is invited to the page with its one button, which leads on to the page
 * they asked for; whoever has signed up or applied to the application, which is the waiting
 * page once it is sent. Whoever is in the hub and has not signed the volunteer agreement's
 * current version is sent to its page, which leads on to the page they asked for once they have
 * (rule 66). Notes the day of the visit, once a day (Spec 16).
 */
export async function requireInHub(): Promise<Person> {
  const person = await requirePerson()
  if (!inHub(person)) redirect(await wayIn(person))
  if (!hasSigned(person)) redirect(await thenBack(AGREEMENT_PATH))
  const today = hubToday()
  if (dayOfDate(person.lastActiveOn) !== today) await markActive(person, today)
  return person
}

/** Where a signed-in person who is not in the hub goes from any page of it. */
async function wayIn(person: Person): Promise<string> {
  return entersWithoutApplying(person) ? thenBack('/join') : '/apply'
}
