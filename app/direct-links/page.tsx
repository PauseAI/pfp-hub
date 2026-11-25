import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormCard, TextField } from '@/components/form'
import { kindLine } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Block, button, Crumb, Empty, PageHead, textLink } from '@/components/ui'
import { LINK_DAYS, listLinkPages, listLinks } from '@/data/direct-links'
import { hubToday } from '@/lib/days'
import { env } from '@/lib/env'
import { eventDayLabel } from '@/lib/format'
import { isProject } from '@/lib/kinds'
import { directLinkPath, profilePath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { endDirectLink, makeLink, saveLastDay } from './actions'

const STATE = { open: null, over: 'Its last day has passed', ended: 'Ended' }

type DirectLink = NonNullable<Awaited<ReturnType<typeof listLinks>>>[number]

/**
 * What a link does with the page it was made for, as it stands now: it enrolls in a project
 * and leads to a team while it lets people in and the page is one a link may lead to. Once
 * that was hidden, made a template or ended, the link leads to Projects and enrolls nobody,
 * and one that lets nobody in does neither any more.
 */
function pageLine({ group, state }: DirectLink): string | null {
  if (!group) return null
  const project = isProject(group.kind)
  if (state !== 'open') return `${project ? 'enrolled in' : 'led to'} ${group.name}`
  if (group.leads) return `${project ? 'enrolls in' : 'leads to'} ${group.name}`
  return `${project ? 'enrolled in' : 'led to'} ${group.name}, now leads to Projects`
}

/** The hub's day `days` from today, YYYY-MM-DD. */
const dayFrom = (days: number) =>
  new Date(Date.parse(hubToday()) + days * 86_400_000).toISOString().slice(0, 10)

// Direct links (the project ",create hub v2", Spec 8), from "Add to the hub", where only
// admins have them; anybody else finds nothing here. A link lets into the hub, without an
// application, whoever a human has vetted already: the attendees of a workshop, say. The
// form makes one, with a label for the admins, the page it leads on to (a project, which it
// also enrolls in: rule 49; a team; none: Projects) and its last day, a week on unless they
// change it (`LINK_DAYS`). Below, every link: its address to copy, what it does with the page
// it was made for (`pageLine`), its last day to change until it is ended (one whose last day
// has passed lets in again with a later one), who came in through it, and End, which lets
// nobody in from then.
export default async function DirectLinksPage({ searchParams }: PageProps<'/direct-links'>) {
  const person = await requireInHub()
  const [links, pages] = await Promise.all([listLinks(person), listLinkPages(person)])
  if (!links || !pages) notFound()
  const { error } = await searchParams
  const today = hubToday()

  return (
    <HubFrame person={person}>
      <Crumb href="/manage">Add to the hub</Crumb>
      <PageHead tool eyebrow="Manage" title="Direct links" />
      <FormCard
        action={makeLink}
        notice={error ? 'A label and a last day, today or later, are needed.' : undefined}
        testId="link-form"
      >
        <TextField name="label" label="Label" defaultValue="" required maxLength={100} />
        <div className="flex flex-col gap-1.5" data-field="page">
          <label htmlFor="link-page" className="text-[17px] font-bold">
            Leads to
            <span className="font-normal text-muted"> (optional)</span>
          </label>
          <select
            id="link-page"
            name="page"
            defaultValue=""
            className="w-full border-2 border-ink bg-paper px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none"
            data-testid="link-page"
          >
            <option value="">Projects</option>
            {pages.map((group) => (
              <option key={group.id} value={group.slug}>
                {kindLine(group.kind)}: {group.name}
              </option>
            ))}
          </select>
        </div>
        <TextField
          name="lastDay"
          label="Last day"
          type="date"
          defaultValue={dayFrom(LINK_DAYS)}
          required
          min={today}
        />
        <div>
          <button className={button.ink} data-testid="create-link">
            Create link
          </button>
        </div>
      </FormCard>

      <Block title="Links" testId="links">
        {links.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {links.map((link) => (
              <li key={link.id} className="border-2 border-ink bg-paper" data-testid="link">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p>
                    <span className="text-[19px] font-extrabold">{link.label}</span>
                    <span className="block text-[15px] text-muted" data-testid="link-does">
                      {[
                        pageLine(link),
                        STATE[link.state] ?? `through ${eventDayLabel(link.lastDay, today)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                  {link.state === 'open' && (
                    <form action={endDirectLink} data-testid="end-form">
                      <input type="hidden" name="link" value={link.id} />
                      <button className={button.tool} data-testid="end-link">
                        End
                      </button>
                    </form>
                  )}
                </div>
                {link.state === 'open' && (
                  <p
                    className="border-t border-line px-4 py-2.5 text-[15px] break-all select-all"
                    data-testid="link-address"
                  >
                    {env.BETTER_AUTH_URL}
                    {directLinkPath(link.token)}
                  </p>
                )}
                {link.state !== 'ended' && (
                  <form
                    action={saveLastDay}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-2.5"
                    data-testid="last-day-form"
                  >
                    <input type="hidden" name="link" value={link.id} />
                    <label htmlFor={`last-day-${link.id}`} className="text-[15px] font-bold">
                      Last day
                    </label>
                    <input
                      id={`last-day-${link.id}`}
                      name="lastDay"
                      type="date"
                      defaultValue={link.lastDay}
                      required
                      min={today}
                      className="border-2 border-ink bg-paper px-2 py-1 text-[15px] focus:border-blue focus:outline-none"
                      data-testid="last-day"
                    />
                    <button className={button.tool} data-testid="save-last-day">
                      Save
                    </button>
                  </form>
                )}
                {link.people.length > 0 && (
                  <p className="border-t border-line px-4 py-2.5 text-[15px]" data-testid="came-in">
                    <span className="font-bold">Came in:</span>{' '}
                    {link.people.map(({ id, name }, index) => (
                      <span key={id}>
                        {index > 0 && ', '}
                        <Link href={profilePath(id)} className={textLink}>
                          {name}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty testId="no-links">No direct links yet.</Empty>
        )}
      </Block>
    </HubFrame>
  )
}
