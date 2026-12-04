import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Crumb } from '@/components/crumb'
import { HubFrame } from '@/components/hub-frame'
import { Block, button, ManageRow, ManageRows, PageHead } from '@/components/ui'
import { listEnrolling } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// "Advanced" (the project ",create hub v2", Spec 18; "Add to the hub" until 2026-12-04, when the
// announcements moved beside the title of Projects: the vault's task "make Advanced replace Add
// to the hub, with Announcements on Projects"; at /manage until then, which leads here now),
// from Projects, where only admins have it; anybody else finds nothing here. On it: the way to
// the direct links (Spec 8), which have their own page, with a line on what one is. A team is
// not added here: "New national team" and "New local group" beside the title of Teams open its
// form (app/teams/new/page.tsx). Nor is a project: an admin creates one like anyone, with
// "Create a project", and lists it, recommends it or makes it a template in its Manage. Below
// stand the quests nobody joins (Spec 12), Get started and the quest that comes with a local
// community, which no list of Projects has for an admin, each with the way to its Manage. The
// templates stand on Resources since 2026-11-28 (the project ",get protest project template
// live on the hub", Spec 14), and "Create a template" below them since 2026-11-29.

const ENROLLS = {
  everyone: 'everyone in the hub',
  communities: 'everyone in a local circle',
}

export default async function AdvancedPage() {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const enrolling = await listEnrolling(person)

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead title="Advanced" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/direct-links" className={button.tool} data-testid="direct-links-link">
          Direct links
        </Link>
        <p className="text-[15px] text-muted" data-testid="direct-links-line">
          Let people someone on the team has vetted, such as a workshop’s attendees, into the hub
          without applying.
        </p>
      </div>
      {enrolling && enrolling.length > 0 && (
        <Block title="Quests everyone is in" testId="enrolling">
          <ManageRows>
            {enrolling.map((quest) => (
              <ManageRow
                key={quest.slug}
                of={quest}
                fact={ENROLLS[quest.enrolls]}
                testId="enrolls"
              />
            ))}
          </ManageRows>
        </Block>
      )}
    </HubFrame>
  )
}
