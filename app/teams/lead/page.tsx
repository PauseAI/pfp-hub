import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ApplyForm } from '@/components/apply-view'
import { HubFrame } from '@/components/hub-frame'
import { Pending } from '@/components/joining'
import { Markdown } from '@/components/markdown'
import { Badge, button, Crumb, PageHead, WaitingCount } from '@/components/ui'
import { getGroup } from '@/data/groups'
import { listOwnCommunities } from '@/data/teams'
import { managePath, START_A_GROUP_SLUG } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// "Apply to lead a local group" (P 18; Spec 13.4, 15), from the foot of Teams: the application
// that was "Start a local group" before v2, the one vacancy that is left: its name as the
// title (the emails about it say the same, and its Manage changes it), what leading takes, and
// its questions, and, for whoever is in a local community, which one it is for (optional:
// Spec 15). Once it is sent, the page says so in the form's place, with Withdraw; the answer
// comes by email, and an acceptance is a call, which changes nothing in the hub.
// Admins get its Manage beside the link back, where they decide the applications.
export default async function LeadPage({ searchParams }: PageProps<'/teams/lead'>) {
  const person = await requireInHub()
  const leading = await getGroup(person, START_A_GROUP_SLUG)
  if (!leading || leading.kind !== 'vacancy') notFound()
  const sent = leading.membership === 'pending'
  const open = leading.membership !== 'member' && !sent && !leading.hidden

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
        eyebrow="Apply"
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
        <ApplyForm
          group={leading}
          error={Boolean((await searchParams).error)}
          communities={await listOwnCommunities(person)}
        />
      )}
    </HubFrame>
  )
}
