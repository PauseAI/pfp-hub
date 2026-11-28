import Link from 'next/link'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import {
  Block,
  button,
  Empty,
  ExternalMark,
  Grid,
  ManageRow,
  ManageRows,
  PageHead,
} from '@/components/ui'
import { listAllTemplates } from '@/data/projects'
import { getResources, type ResourceSections } from '@/data/resources'
import { webLink } from '@/lib/format'
import { isHubPage } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Resources (the project ",create hub v2", Spec 14.5; P 21): for everyone in the hub, its
// sections as cards, each resource a row that opens it, as P's groups of documents stand. Its
// title has no blue line below, so that a page full of them keeps red and blue in balance
// (P 21). Admins change it in Edit (rule 16). Below them, for admins alone, every template, a
// hidden one marked so, each with the way to its Manage (the project ",get protest project
// template live on the hub", Spec 14).
export default async function ResourcesPage() {
  const person = await requireInHub()
  const [found, templates] = await Promise.all([getResources(person), listAllTemplates(person)])
  const sections = found ?? []

  return (
    <HubFrame person={person} tab="resources" wide>
      <PageHead
        eyebrow="For everyone"
        title="Resources and tools"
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
              className="border-2 border-ink bg-paper"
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
      {templates && (
        <Block title="Templates" testId="templates">
          {templates.length > 0 ? (
            <ManageRows>
              {templates.map((template) => (
                <ManageRow
                  key={template.slug}
                  of={template}
                  fact={KIND[template.kind]}
                  testId="template"
                />
              ))}
            </ManageRows>
          ) : (
            <Empty testId="no-templates">No templates yet.</Empty>
          )}
        </Block>
      )}
    </HubFrame>
  )
}

/**
 * A resource: a row that opens it, a page of the hub or, in a new tab, of the web; its line
 * below its title.
 */
function Row({ resource }: { resource: ResourceSections[number]['resources'][number] }) {
  const { title, url, description } = resource
  const hub = isHubPage(url) ? url : null
  const web = hub ? null : webLink(url)
  const opens = 'font-semibold after:absolute after:inset-0'
  // The mark that the link leaves the hub stays on the line of the title's last word.
  const words = title.split(' ')
  const last = words.pop()
  return (
    <li
      className="relative flex items-start gap-2.5 border-t border-line px-5 py-3 has-[a:hover]:bg-paper-2"
      data-testid="resource"
    >
      <Icon name="file" className="translate-y-1 text-blue" />
      <div className="min-w-0 flex-1">
        {hub ? (
          <Link href={hub} prefetch={false} className={opens}>
            {title}
          </Link>
        ) : web ? (
          <a href={web.href} target="_blank" rel="noopener noreferrer" className={opens}>
            {words.join(' ')}{' '}
            <span className="whitespace-nowrap">
              {last}
              <ExternalMark />
            </span>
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
