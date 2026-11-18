import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Act, Out } from '@/components/mock'
import { Grid, PageHead, Section } from '@/components/ui'
import { DOCS, RESOURCE_GROUPS, TOOLS, type View } from '@/world'

/**
 * Resources (Spec 21): a few Google Docs in their groups, and the tools. All of it stands in
 * for what the core team is still putting together. A doc is a row that opens it; its title
 * has no blue line below, so that a page full of them keeps red and blue in balance.
 */
export function ResourcesPage({ view }: { view: View }) {
  return (
    <HubFrame view={view} tab="resources" wide>
      <PageHead eyebrow="For everyone" title="Resources and tools" />
      <Grid>
        {RESOURCE_GROUPS.map((group) => (
          <section
            key={group.name}
            className="border-2 border-ink bg-paper"
            data-testid="resource-group"
          >
            <h2 className="px-5 pt-5 pb-3 text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
              {group.name}
            </h2>
            <ul>
              {group.docs.map((doc) => (
                <li
                  key={doc}
                  className="relative flex items-baseline gap-2.5 border-t border-line px-5 py-3 has-[a:hover]:bg-paper-2"
                  data-testid="doc"
                >
                  <Icon name="file" className="translate-y-0.5 text-blue" />
                  <span>
                    <Out className="font-semibold after:absolute after:inset-0">{DOCS[doc]}</Out>
                    <span className="block text-sm text-muted">Google Doc</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Grid>
      <Section title="Tools" testId="tools">
        <Grid>
          {TOOLS.map((tool) => (
            // A card as the hub's are, whose title opens nothing: the tool is not built.
            <article
              key={tool.slug}
              className="relative flex flex-col gap-2 border-2 border-ink bg-paper p-5 has-[h3_button:hover]:shadow-[5px_5px_0_var(--color-ink)]"
              data-testid={`tool-${tool.slug}`}
            >
              <h3 className="text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
                <Act className="cursor-pointer text-left after:absolute after:inset-0">
                  {tool.name}
                </Act>
                <Icon name="right" className="ml-2 align-[-0.05em] text-[0.85em] text-red" />
              </h3>
              <p>{tool.line}</p>
            </article>
          ))}
        </Grid>
      </Section>
    </HubFrame>
  )
}
