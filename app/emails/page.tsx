import { EmailList } from '@/components/email-settings'
import { HubFrame } from '@/components/hub-frame'
import { PageHead } from '@/components/ui'
import { circlesOf } from '@/data/circle-digests'
import { getEmailSettings } from '@/data/messages'
import { getPerson } from '@/data/people'
import { projectEmailsOf } from '@/data/projects'
import { localGroupEmailsOf } from '@/data/teams'
import { readStops } from '@/lib/email-links'
import { saveByLink } from './actions'

// The page an email of messaging links to at its foot, "Change what we email you" (the vault's
// project ",implement messaging in the hub", Spec 19): the email setting of each conversation the
// email held, for its reader, without signing in, and nothing else: their name and their lines,
// with one Save; of the email of a local group near its reader (rule 64; since 2026-11-30),
// and of a new project of a team of theirs (rule 65; since 2026-12-01), whether such emails
// come, which needs no messaging, and of the email of new local circles near its reader (rule
// 69; since 2026-12-08), whether it comes. It is the frame of whoever is signed out,
// whoever opens it. A link whose signature does not hold, or that names nothing its reader
// still has, shows nothing of it.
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
  const groups = stops?.groups && person ? localGroupEmailsOf(person) : null
  const projects = stops?.projects && person ? projectEmailsOf(person) : null
  const circles = stops?.circles && person ? circlesOf(person) : null
  const shows = rows.length > 0 || groups !== null || projects !== null || circles !== null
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
            groups={groups}
            projects={projects}
            circles={circles}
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
