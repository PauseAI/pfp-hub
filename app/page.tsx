import { pagesByState } from '@/app/pages'
import { PrototypeBar } from '@/components/prototype-bar'
import { Card, PageHead } from '@/components/ui'
import { at } from '@/lib/links'
import { STATE_IDS, STATES } from '@/world'

// The site's root: the three people whose hub the prototype shows.
export default function RootPage() {
  return (
    <>
      <PrototypeBar pages={pagesByState()} />
      <main className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <PageHead eyebrow="Prototype" title="Messages in the hub" />
        <div className="flex flex-col gap-4" data-testid="states">
          {STATE_IDS.map((state) => (
            <Card key={state} href={at(state)} title={state} testId={`card-${state}`}>
              <p>{STATES[state].line}</p>
            </Card>
          ))}
        </div>
      </main>
    </>
  )
}
