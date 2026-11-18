import { switchTo } from '@/app/pages'
import { PrototypeBar } from '@/components/prototype-bar'
import { Card, PageHead } from '@/components/ui'
import { at } from '@/lib/links'
import { STATE_IDS, STATES } from '@/world'

// The site's root: the states, in the order of a volunteer's way in.
export default function RootPage() {
  return (
    <>
      <PrototypeBar hrefOf={(state) => switchTo(state, '')} />
      <main className="mx-auto w-full max-w-[800px] px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <PageHead eyebrow="Prototype" title="Volunteer hub v2" />
        <div className="flex flex-col gap-4" data-testid="states">
          {STATE_IDS.map((state, index) => (
            <Card
              key={state}
              href={at(state)}
              title={state}
              kind={`State ${index + 1}`}
              testId={`card-${state}`}
            >
              <p>{STATES[state].line}</p>
            </Card>
          ))}
        </div>
      </main>
    </>
  )
}
