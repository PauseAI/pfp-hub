import Link from 'next/link'
import { STATE_IDS, type StateId } from '@/world'

/**
 * The prototype's own bar, above everything on every page: what this is, and the states to
 * switch between. `hrefOf` says where each state's link leads: to the page at hand where that
 * state has it (app/pages.tsx).
 */
export function PrototypeBar({
  current,
  hrefOf,
}: {
  current?: StateId
  hrefOf: (state: StateId) => string
}) {
  return (
    <div className="bg-ink text-white" data-testid="prototype-bar">
      <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2 text-[13px] sm:px-6">
        <p className="min-w-0 flex-1 basis-72 text-[#c9c9c4]">
          <Link href="/" className="mr-2 font-extrabold tracking-[0.07em] text-white uppercase">
            Prototype
          </Link>
          Invented people. Nothing is saved, and links out of the hub open nothing.
        </p>
        <nav className="flex flex-wrap gap-1.5" aria-label="States">
          {STATE_IDS.map((state) => (
            <Link
              key={state}
              href={hrefOf(state)}
              aria-current={state === current ? 'page' : undefined}
              className={`border px-2 py-0.5 font-bold whitespace-nowrap ${
                state === current
                  ? 'border-white bg-white text-ink'
                  : 'border-[#6b6f78] hover:border-white'
              }`}
              data-testid={`state-${state}`}
            >
              {state}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}
