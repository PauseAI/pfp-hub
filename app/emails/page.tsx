import { EmailList } from '@/components/email-settings'
import { HubFrame } from '@/components/hub-frame'
import { PageHead } from '@/components/ui'
import { eventEmailsOf } from '@/data/events'
import { getEmailSettings } from '@/data/messages'
import { getPerson } from '@/data/people'
import { projectEmailsOf } from '@/data/projects'
import { readStops } from '@/lib/email-links'
import { saveByLink } from './actions'

// The page an email of messaging links to at its foot, "Change what we email you" (the vault's
// project ",implement messaging in the hub", Spec 19): the email setting of each conversation the
// email held, for its reader, without signing in, and nothing else: their name and their lines,
// with one Save; of the email of a new project of a team of theirs (rule 65; since 2026-12-01),
// whether such emails come, which needs no messaging, and the same of the email of a new event
// of a team or a project of theirs (rule 72; since 2026-12-11). It is the frame of whoever is signed out,
// whoever opens it. A link whose signature does not hold, or that names nothing its reader
// still has (so the link of an email of a local group established near them, which the hub
// sent until 2026-12-09), shows nothing of it.
export default async function EmailsPage({ searchParams }: PageProps<'/emails'>) {
  const query = await searchParams
  const stops = await readStops(query)
  const person = stops && (await getPerson(stops.person))
  const rows =
    (stops &&
      person &&
      (await getEmailSettings(
        person,
        stops.lines.map(([id]) => id),
      ))) ||
    []
  const projects = stops?.projects && person ? projectEmailsOf(person) : null
  const events = stops?.events && person ? eventEmailsOf(person) : null
  const shows = rows.length > 0 || projects !== null || events !== null
  return (
    <HubFrame person={null}>
      <div className="mx-auto max-w-3xl sm:pt-4">
        <PageHead title="Email me about" />
        {query.saved === '1' && shows && (
          <p role="status" className="mb-4 font-bold" data-testid="emails-saved">
            Saved.
          </p>
        )}
        {shows ? (
          <EmailList
            rows={rows}
            projects={projects}
            events={events}
            action={saveByLink}
            hidden={{ for: String(query.for), c: String(query.c), sig: String(query.sig) }}
          />
        ) : (
          <p role="status" className="font-bold" data-testid="emails-gone">
            This link no longer works.
          </p>
        )}
      </div>
    </HubFrame>
  )
}
