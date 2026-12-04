import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormCard, NotSaved, Refused, TextField } from '@/components/form'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { Block, button, Empty, PageHead, textLink } from '@/components/ui'
import { LINK_DAYS, listLinkPages, listLinks } from '@/data/direct-links'
import { hubToday } from '@/lib/days'
import { env } from '@/lib/env'
import { eventDayLabel } from '@/lib/format'
import { keptFor } from '@/lib/kept'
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

// Direct links (the project ",create hub v2", Spec 8), from "Advanced", where only
// admins have them; anybody else finds nothing here. At the top, what a direct link is, in
// plain words (since 2026-12-04, Simon's word). A link lets into the hub, without an
// application, whoever a human has vetted already: the attendees of a workshop, say. The
// form makes one, with a label for the admins, the page it leads on to (a project, which it
// also enrolls in: rule 49; a team; none: Projects) and its last day, a week on unless they
// change it (`LINK_DAYS`). Below, every link: its address to copy, what it does with the page
// it was made for (`pageLine`), its last day to change until it is ended (one whose last day
// has passed lets in again with a later one), who came in through it, and End, which lets
// nobody in from then. A form that was not saved comes back as it was sent (`?kept=`,
// lib/kept.ts): the form that makes one, or a link's last day, which names its link.
export default async function DirectLinksPage({ searchParams }: PageProps<'/direct-links'>) {
  const person = await requireInHub()
  const [links, pages] = await Promise.all([listLinks(person), listLinkPages(person)])
  const kept = keptFor(person, (await searchParams).kept)
  if (!links || !pages) {
    if (kept) return <NotSaved person={person} kept={kept} fields={{ label: 'Label' }} />
    notFound()
  }
  const making = kept?.value('link') === undefined ? kept : null
  const today = hubToday()

  return (
    <HubFrame person={person}>
      <Crumb href="/advanced">Advanced</Crumb>
      <PageHead title="Direct links">
        <p className="mt-3 max-w-[680px] text-[17px] text-muted" data-testid="direct-links-about">
          A direct link lets people into the hub without applying, as trial members: for people
          someone on the team has vetted already, such as a workshop’s attendees. One link works for
          everyone who has it, also whoever it is forwarded to, through its last day (a week from
          today unless you pick another) and until you end it. Whoever opens it gets in at once;
          someone new confirms their email address first. It can also lead them on to a team’s page,
          or straight into a project. Whoever was rejected or taken out of the hub in the last 30
          days gets the application instead.
        </p>
      </PageHead>
      <FormCard action={makeLink} kept={making} testId="link-form">
        <TextField name="label" label="Label" defaultValue="" kept={making} required />
        <div className="flex flex-col gap-1.5" data-field="page">
          <label htmlFor="link-page" className="text-[17px] font-bold">
            Leads to
            <span className="font-normal text-muted"> (optional)</span>
          </label>
          <select
            id="link-page"
            name="page"
            defaultValue={making?.value('page') ?? ''}
            className="input-box w-full px-3 py-2.5 leading-[1.45]"
            data-testid="link-page"
          >
            <option value="">Projects</option>
            {pages.map((group) => (
              <option key={group.id} value={group.slug}>
                {KIND[group.kind]}: {group.name}
              </option>
            ))}
          </select>
        </div>
        <TextField
          name="lastDay"
          label="Last day"
          type="date"
          defaultValue={dayFrom(LINK_DAYS)}
          kept={making}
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
              <li key={link.id} className="panel" data-testid="link">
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
                    {kept && kept.value('link') === link.id && (
                      <Refused kept={kept} className="w-full text-[15px]" />
                    )}
                    <label htmlFor={`last-day-${link.id}`} className="text-[15px] font-bold">
                      Last day
                    </label>
                    <input
                      id={`last-day-${link.id}`}
                      name="lastDay"
                      type="date"
                      defaultValue={
                        (kept?.value('link') === link.id && kept.value('lastDay')) || link.lastDay
                      }
                      required
                      min={today}
                      className="input-box px-2 py-1 text-[15px]"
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
