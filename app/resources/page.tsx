import Link from 'next/link'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { Block, button, Empty, Grid, ManageRow, ManageRows, PageHead } from '@/components/ui'
import { listAllTemplates } from '@/data/projects'
import { getResources } from '@/data/resources'
import { requireInHub } from '@/lib/session'

/**
 * The text in its parts: what stands before its first heading, then each heading of the first
 * three levels with what follows it, up to the next. A line in a code block is no heading.
 */
function sectionsOf(text: string): { title: string | null; body: string }[] {
  const sections: { title: string | null; lines: string[] }[] = [{ title: null, lines: [] }]
  let fenced = false
  for (const line of text.split('\n')) {
    if (/^ {0,3}(```|~~~)/.test(line)) fenced = !fenced
    const heading = fenced ? null : /^ {0,3}#{1,3}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(line)
    if (heading) sections.push({ title: heading[1], lines: [] })
    else sections[sections.length - 1].lines.push(line)
  }
  return sections
    .map(({ title, lines }) => ({ title, body: lines.join('\n').trim() }))
    .filter(({ title, body }) => title || body)
}

// Resources (the project ",create hub v2", Spec 14.5; P 21): one markdown text for everyone in
// the hub, which admins edit (rule 16). Each of its headings opens a card of the grid, as P's
// groups of documents and its tools stand, so that the core team shapes the page by the text
// alone; what stands before the first heading stands above them. A page of links: their lines
// are ink, not blue as in other texts, so that they tip no screenful (P 21). Below them, for
// admins alone, every template, a hidden one marked so, each with the way to its Manage (the
// project ",get protest project template live on the hub", Spec 14).
export default async function ResourcesPage() {
  const person = await requireInHub()
  const [found, templates] = await Promise.all([getResources(person), listAllTemplates(person)])
  const text = found ?? ''
  const sections = sectionsOf(text)
  const intro = sections[0]?.title === null ? sections.shift() : undefined

  return (
    <HubFrame person={person} tab="resources" wide>
      <div className="[&_a]:decoration-ink">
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
        {intro && (
          <div className="mb-6">
            <Markdown>{intro.body}</Markdown>
          </div>
        )}
        {sections.length > 0 && (
          <Grid>
            {sections.map(({ title, body }, index) => (
              <section
                key={index}
                className="border-2 border-ink bg-paper p-5"
                data-testid="resource-group"
              >
                <h2 className="mb-3 text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
                  {title}
                </h2>
                {body && <Markdown>{body}</Markdown>}
              </section>
            ))}
          </Grid>
        )}
        {!text && <Empty testId="no-resources">Nothing here yet.</Empty>}
      </div>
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
