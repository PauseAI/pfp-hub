'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { StateId } from '@/world'

/**
 * The prototype's own bar, above everything on every page: what this is, and the states to
 * switch between. Each state's link leads to the page at hand where that state has it, else to
 * the nearest page above it (`pages`: every state's addresses, app/pages.tsx). It reads the
 * address in the browser, since Messages moves between its addresses without loading a page.
 */
export function PrototypeBar({
  current,
  pages,
}: {
  current?: StateId
  pages: Record<StateId, string[]>
}) {
  const pathname = usePathname()
  const here = current ? pathname.split('/').slice(2).filter(Boolean).join('/') : ''
  const hrefOf = (state: StateId) => {
    let page = here
    while (page && !pages[state].includes(page))
      page = page.slice(0, Math.max(page.lastIndexOf('/'), 0))
    return page ? `/${state}/${page}/` : `/${state}/`
  }
  return (
    <div className="bg-[#1b2232] text-white" data-testid="prototype-bar">
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-1.5 text-[13px] sm:px-6">
        <p className="min-w-0 flex-1 basis-64 text-[#c9c9c4]">
          <Link href="/" className="mr-2 font-extrabold tracking-[0.07em] text-white uppercase">
            Prototype
          </Link>
          Invented people. Nothing is saved or sent.
        </p>
        <nav className="flex flex-wrap gap-1.5" aria-label="States">
          {(Object.keys(pages) as StateId[]).map((state) => (
            <Link
              key={state}
              href={hrefOf(state)}
              aria-current={state === current ? 'page' : undefined}
              className={`rounded-[4px] border px-2 py-0.5 font-bold whitespace-nowrap ${
                state === current
                  ? 'border-white bg-white text-[#1b2232]'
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
