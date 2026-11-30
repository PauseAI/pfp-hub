import { EmailList } from '@/components/email-settings'
import { HubFrame } from '@/components/hub-frame'
import { PageHead } from '@/components/ui'
import { getEmailSettings } from '@/data/messages'
import { getPerson } from '@/data/people'
import { readStops } from '@/lib/email-links'
import { saveByLink } from './actions'

// The page an email of messaging links to at its foot, "Change what we email you" (the vault's
// project ",implement messaging in the hub", Spec 19): the email setting of each conversation the
// email held, for its reader, without signing in, and nothing else: their name and their lines,
// with one Save. It is the frame of whoever is signed out, whoever opens it. A link whose
// signature does not hold, or that names nothing its reader still has, shows nothing of it.
export default async function EmailsPage({ searchParams }: PageProps<'/emails'>) {
  const query = await searchParams
  const stops = await readStops(query)
  const person = stops && (await getPerson(stops.person))
  const rows =
    stops && person
      ? await getEmailSettings(
          person,
          stops.lines.map(([id]) => id),
        )
      : null
  return (
    <HubFrame person={null}>
      <div className="mx-auto max-w-3xl sm:pt-4">
        <PageHead title="Email me about" />
        {query.saved === '1' && rows && rows.length > 0 && (
          <p role="status" className="mb-4 font-bold" data-testid="emails-saved">
            Saved.
          </p>
        )}
        {stops && rows && rows.length > 0 ? (
          <EmailList
            rows={rows}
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
