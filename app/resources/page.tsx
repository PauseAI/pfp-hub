import Link from 'next/link'
import { HEAD_PHOTOS } from '@/components/head-photo'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Tools } from '@/components/materials/tools'
import { Templates } from '@/components/project-card'
import { button, Empty, ExternalMark, Grid, PageHead, Stamp } from '@/components/ui'
import { listTemplates } from '@/data/projects'
import { getResources, type ResourceSections } from '@/data/resources'
import { webLink } from '@/lib/format'
import { groupOfPage, isHubPage } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Resources (the project ",create hub v2", Spec 14.5; P 21): for everyone in the hub, its
// sections as cards, each resource a row that opens it, as P's groups of documents stand. Its
// title has no blue line below, so that a page full of them keeps red and blue in balance
// (P 21). Admins change it in Edit (rule 16). Below them every template that shows to the
// person, as a small card that opens its page, a hidden one, for whoever manages it, marked so,
// and the way to its Manage for whoever manages it (the project ",get protest project template
// live on the hub", Spec 14 and 14.1; for everyone since 2026-11-28, before for admins alone).
// Where there is none, admins read so, and the others have no section. Admins have "Create a
// template" below them (rule 47; since 2026-11-29). Below them the tools,
// written in code, not in the page's content: a small card for each (README, Materials). In
// its head a photo of us (components/head-photo.tsx).
export default async function ResourcesPage() {
  const person = await requireInHub()
  const [found, templates] = await Promise.all([getResources(person), listTemplates(person)])
  const sections = found ?? []

  return (
    <HubFrame person={person} tab="resources" wide>
      <PageHead
        title="Resources and tools"
        photo={HEAD_PHOTOS.banner}
        action={
          person.isAdmin && (
            <Link href="/resources/edit" className={button.tool} data-testid="edit-resources">
              Edit
            </Link>
          )
        }
      />
      {sections.length > 0 ? (
        <Grid>
          {sections.map((section) => (
            <section
              key={section.id}
              className="panel overflow-hidden"
              data-testid="resource-group"
            >
              <h2 className="px-5 pt-5 pb-3 text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
                {section.name}
              </h2>
              <ul>
                {section.resources.map((resource) => (
                  <Row key={resource.id} resource={resource} />
                ))}
              </ul>
            </section>
          ))}
        </Grid>
      ) : (
        <Empty testId="no-resources">Nothing here yet.</Empty>
      )}
      {(templates.length > 0 || person.isAdmin) && (
        <Templates templates={templates} creates={person.isAdmin} />
      )}
      <Tools />
    </HubFrame>
  )
}

// A resource that opens a project's page or a team's: its icon, and its stamp after its title
// (Simon, 2026-11-29), so that it does not pass for a document.
const GROUP_MARKS = {
  project: { icon: 'flag', stamp: 'Project' },
  team: { icon: 'users', stamp: 'Team' },
} as const

/**
 * A resource: a row that opens it, a page of the hub or, in a new tab, of the web; its line
 * below its title.
 */
function Row({ resource }: { resource: ResourceSections[number]['resources'][number] }) {
  const { title, url, description } = resource
  const hub = isHubPage(url) ? url : null
  const web = hub ? null : webLink(url)
  const group = hub ? groupOfPage(hub) : null
  const mark = group ? GROUP_MARKS[group] : null
  const opens = 'font-semibold after:absolute after:inset-0'
  // What stands after the title, on the line of its last word: the mark that the link leaves
  // the hub, or the stamp of a project's or a team's page.
  const after = web ? (
    <ExternalMark />
  ) : mark ? (
    <>
      {' '}
      <Stamp tone="blue">{mark.stamp}</Stamp>
    </>
  ) : null
  const words = title.split(' ')
  const last = words.pop()
  const label = after ? (
    <>
      {words.join(' ')}{' '}
      <span className="whitespace-nowrap">
        {last}
        {after}
      </span>
    </>
  ) : (
    title
  )
  return (
    <li
      className="relative flex items-start gap-2.5 border-t border-line px-5 py-3 has-[a:hover]:bg-paper-2"
      data-testid="resource"
    >
      <Icon name={mark?.icon ?? 'file'} className="translate-y-1 text-blue" />
      <div className="min-w-0 flex-1">
        {hub ? (
          <Link href={hub} prefetch={false} className={opens}>
            {label}
          </Link>
        ) : web ? (
          <a href={web.href} target="_blank" rel="noopener noreferrer" className={opens}>
            {label}
          </a>
        ) : (
          <span className="font-semibold">{title}</span>
        )}
        {description && (
          <span className="block text-sm text-muted" data-testid="resource-line">
            {description}
          </span>
        )}
      </div>
    </li>
  )
}
