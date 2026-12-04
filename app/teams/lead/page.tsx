import Link from 'next/link'
import { notFound } from 'next/navigation'
import { applicationTexts, ApplyForm } from '@/components/apply-view'
import { KeptTexts } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Pending } from '@/components/joining'
import { Markdown } from '@/components/markdown'
import { Crumb } from '@/components/crumb'
import { Badge, button, PageHead, WaitingCount } from '@/components/ui'
import { getGroup } from '@/data/groups'
import { listOwnCommunities } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { managePath, START_A_GROUP_SLUG } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// "Apply to lead a local group" (P 18; Spec 13.4, 15), from the foot of Teams: the application
// that was "Start a local group" before v2, the one vacancy that is left: its name as the
// title (the emails about it say the same, and its Manage changes it), what leading takes, and
// its questions, and, for whoever is in a local community, which one it is for (optional:
// Spec 15). Once it is sent, the page says so in the form's place, with Withdraw; the answer
// comes by email, and an acceptance is a call, which changes nothing in the hub. One that came
// back unsaved shows as it was sent (lib/kept.ts), or, where it can no longer be sent, to copy.
// Admins get its Manage beside the link back, where they decide the applications.
export default async function LeadPage({ searchParams }: PageProps<'/teams/lead'>) {
  const person = await requireInHub()
  const leading = await getGroup(person, START_A_GROUP_SLUG)
  if (!leading || leading.kind !== 'vacancy') notFound()
  const sent = leading.membership === 'pending'
  const open = leading.membership !== 'member' && !sent && !leading.hidden
  const kept = keptFor(person, (await searchParams).kept)

  return (
    <HubFrame person={person} tab="teams">
      <Crumb
        href="/teams"
        aside={
          leading.canManage && (
            <Link
              href={managePath(leading)}
              className={`${button.tool} gap-2`}
              data-testid="manage"
            >
              Manage <WaitingCount count={leading.waiting} />
            </Link>
          )
        }
      >
        Teams
      </Crumb>
      <PageHead
        title={leading.name}
        badge={
          sent ? (
            <Badge icon="clock" tone="ink">
              Application sent
            </Badge>
          ) : (
            leading.membership === 'member' && <Badge icon="check">Accepted</Badge>
          )
        }
      >
        {sent && <Pending slug={leading.slug} line="We’ll get in touch by email." />}
      </PageHead>
      {leading.description && (
        <div className="mb-7" data-testid="about">
          <Markdown>{leading.description}</Markdown>
        </div>
      )}
      {open && (
        <ApplyForm group={leading} kept={kept} communities={await listOwnCommunities(person)} />
      )}
      {!open && kept && <KeptTexts kept={kept} fields={applicationTexts(leading)} />}
    </HubFrame>
  )
}
