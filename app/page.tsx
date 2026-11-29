import { pagesByState, pagesOf } from '@/app/pages'
import { PrototypeBar } from '@/components/prototype-bar'
import { Card, PageHead, Section } from '@/components/ui'
import { at, emailPage } from '@/lib/links'
import { STATE_IDS, STATES, viewOf } from '@/world'

const EMAILS = {
  unread: 'what was unread for 10 minutes',
  digest: 'the morning’s email about the day before',
} as const

// The site's root: the four people whose hub the prototype shows, and the emails they got.
export default function RootPage() {
  const emails = STATE_IDS.flatMap((state) =>
    (Object.keys(EMAILS) as (keyof typeof EMAILS)[])
      .filter((which) => Object.hasOwn(pagesOf(state), emailPage(which)))
      .map((which) => ({ state, which })),
  )
  return (
    <>
      <PrototypeBar pages={pagesByState()} />
      <main className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <PageHead title="Messages in the hub" />
        <div className="flex flex-col gap-4" data-testid="states">
          {STATE_IDS.map((state) => (
            <Card key={state} href={at(state)} title={state} testId={`card-${state}`}>
              <p>{STATES[state].line}</p>
            </Card>
          ))}
        </div>
        <Section title="Emails" testId="emails">
          <div className="flex flex-col gap-4">
            {emails.map(({ state, which }) => (
              <Card
                key={state + which}
                href={at(state, emailPage(which))}
                title={`To ${viewOf(state).me.name}: ${EMAILS[which]}`}
                kind="Email"
                tone="blue"
                small
                testId={`card-${state}-${which}`}
              />
            ))}
          </div>
        </Section>
      </main>
    </>
  )
}
