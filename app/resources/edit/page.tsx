import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, Empty, PageHead } from '@/components/ui'
import { getResources } from '@/data/resources'
import { webLink } from '@/lib/format'
import { isHubPage } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { moveResourceDown, moveResourceUp, moveSectionDown, moveSectionUp } from './actions'

// Where admins change the Resources page (rule 16), from Edit on it: its sections in their
// order, each with its resources as a list, as Manage lists a quest's steps. A section's and a
// resource's way up and down; a resource's line, and a section's Edit, open its form; "Add
// resource" and "Add section" a new one's. Anybody else finds nothing here.
export default async function EditResourcesPage() {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const sections = (await getResources(person)) ?? []

  return (
    <HubFrame person={person}>
      <Crumb href="/resources">Resources</Crumb>
      <PageHead
        tool
        eyebrow="Manage"
        title="Resources"
        action={
          <Link href="/resources/edit/section" className={button.tool} data-testid="add-section">
            Add section
          </Link>
        }
      />
      {sections.length === 0 && <Empty testId="no-resources">Nothing here yet.</Empty>}
      {sections.map((section, index) => (
        <section
          key={section.id}
          id={`section-${section.id}`}
          className="mt-9 scroll-mt-24"
          data-testid="manage-section"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">
              {section.name}
            </h2>
            <div className="flex flex-none gap-1.5">
              <Move action={moveSectionUp.bind(null, section.id)} off={index === 0} up />
              <Move
                action={moveSectionDown.bind(null, section.id)}
                off={index === sections.length - 1}
              />
              <Link
                href={`/resources/edit/section?id=${section.id}`}
                className={button.tool}
                data-testid="edit-section"
              >
                Edit
              </Link>
            </div>
          </div>
          {section.resources.length > 0 && (
            <ol className="mb-4 border-2 border-ink bg-paper">
              {section.resources.map((resource, place) => (
                <li
                  key={resource.id}
                  className="relative flex items-center gap-3.5 border-line px-4 py-3 not-first:border-t"
                  data-testid="manage-resource"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/resources/edit/resource?id=${resource.id}`}
                      className="text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                      data-testid="open-resource"
                    >
                      {resource.title}
                    </Link>
                    <span className="block truncate text-sm text-muted">
                      {linkText(resource.url)}
                    </span>
                  </div>
                  <div className="relative flex flex-none gap-1.5">
                    <Move action={moveResourceUp.bind(null, resource.id)} off={place === 0} up />
                    <Move
                      action={moveResourceDown.bind(null, resource.id)}
                      off={place === section.resources.length - 1}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
          <Link
            href={`/resources/edit/resource?section=${section.id}`}
            className={button.tool}
            data-testid="add-resource"
          >
            Add resource
          </Link>
        </section>
      ))}
    </HubFrame>
  )
}

/** Where a resource leads, as the list says it: a page of the hub, or the web's host and path. */
function linkText(url: string): string {
  return isHubPage(url) ? url : (webLink(url)?.text ?? url)
}

/** A way one place up or down; at the end of its list it is there and does nothing. */
function Move({
  action,
  off,
  up = false,
}: {
  action: () => Promise<void>
  off: boolean
  up?: boolean
}) {
  return (
    <form action={action}>
      <button
        disabled={off}
        className={`${button.tool} disabled:cursor-default disabled:opacity-25 disabled:hover:bg-paper`}
        aria-label={up ? 'Move up' : 'Move down'}
        data-testid={up ? 'move-up' : 'move-down'}
      >
        <Icon name={up ? 'up' : 'down'} />
      </button>
    </form>
  )
}
