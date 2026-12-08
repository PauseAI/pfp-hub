import { setCircles } from '@/data/circle-digests'
import { setEmailSetting } from '@/data/messages'
import { getPerson } from '@/data/people'
import { setProjectEmails } from '@/data/projects'
import { setLocalGroupEmails } from '@/data/teams'
import { EMAILS_PATH, readStops } from '@/lib/email-links'
import { env } from '@/lib/env'

// The one click of an email of messaging (the vault's project ",implement messaging in the hub",
// Spec 19; RFC 8058): its `List-Unsubscribe` header names this address, which a mail program
// posts to when its reader asks it to unsubscribe. Each line that put a conversation into the
// email is set to never, for its reader, for what is written from now on; of the email of a
// local group near its reader (rule 64), of a team's new project (rule 65), and of new local
// circles near them (rule 69), such emails stop. Nothing is asked of
// the body or a session, and a signature that does not hold changes nothing. Opened as a page
// (a mail program that only opens the address), it leads to the settings of the same
// conversations, where nothing changes until Save.

export async function POST(request: Request) {
  const stops = await readStops(Object.fromEntries(new URL(request.url).searchParams))
  const person = stops && (await getPerson(stops.person))
  if (!stops || !person) return new Response(null, { status: 400 })
  for (const [conversation, lines] of stops.lines) {
    for (const line of lines) {
      await setEmailSetting(person, { conversation }, line, 'never')
    }
  }
  if (stops.groups) await setLocalGroupEmails(person, false)
  if (stops.projects) await setProjectEmails(person, false)
  if (stops.circles) await setCircles(person, false)
  return new Response(null, { status: 200 })
}

export async function GET(request: Request) {
  const { search } = new URL(request.url)
  return Response.redirect(`${env.BETTER_AUTH_URL}${EMAILS_PATH}${search}`, 303)
}
