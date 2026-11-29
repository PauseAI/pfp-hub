import Link from 'next/link'
import type { ReactNode } from 'react'
import { SHADES } from '@/lib/map'

// Below the map: what its marks are, and, PROTOTYPE, the switch between the dots and the
// shading (merged spec 7.1), which the legend follows. On a desktop it stays at the foot of
// the window where an announcement above the map pushes the map's own foot below it.

function Item({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {mark}
      {children}
    </li>
  )
}

/** PROTOTYPE: the shading's steps as the legend names them: "0", "1–2", …, "100+". */
const STEPS = SHADES.map((least, step) => {
  const next = SHADES[step + 1]
  return next === undefined ? `${least}+` : next - least === 1 ? `${least}` : `${least}–${next - 1}`
})

/**
 * `shading`: PROTOTYPE, which of the two the map shows; `dots` and `shades` are this view's
 * address with each. `ring`: the viewer has a ZIP code, so the map has their ring.
 */
export function MapKey({
  shading,
  dots,
  shades,
  ring,
}: {
  shading: boolean
  dots: string
  shades: string
  ring: boolean
}) {
  const choice = (on: boolean) =>
    `rounded-[6px] px-3 py-1 ${on ? 'bg-ink text-paper' : 'hover:bg-paper-2'}`
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-paper-2 px-4 py-3 text-[13px] sm:px-6 lg:sticky lg:bottom-0"
      data-testid="map-key"
    >
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-muted">
        {shading ? (
          <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1" data-testid="shade-steps">
            {STEPS.map((label, step) => (
              <span key={label} className="inline-flex items-center gap-1 whitespace-nowrap">
                <svg
                  viewBox="0 0 14 14"
                  className="size-3.5 rounded-[3px] border border-line-strong"
                  aria-hidden="true"
                >
                  <rect width="14" height="14" className={`map-shade-${step}`} />
                </svg>
                {label}
              </span>
            ))}
            <span className="whitespace-nowrap">signed up</span>
          </li>
        ) : (
          <Item
            mark={
              <svg viewBox="0 0 26 16" className="h-4 w-[26px]" aria-hidden="true">
                <circle cx="5" cy="10" r="3" className="map-dot" />
                <circle cx="17" cy="8" r="7" className="map-dot" />
              </svg>
            }
          >
            signed up
          </Item>
        )}
        <Item
          mark={
            <svg viewBox="0 0 14 14" className="size-3.5" aria-hidden="true">
              <rect x="2" y="2" width="10" height="10" rx="2.5" className="map-group" />
            </svg>
          }
        >
          local group
        </Item>
        <Item
          mark={
            <svg viewBox="0 0 14 14" className="size-3.5" aria-hidden="true">
              <rect x="2" y="2" width="10" height="10" rx="2.5" className="map-group is-open" />
            </svg>
          }
        >
          forming
        </Item>
        <Item
          mark={
            <span className="rounded-tag bg-blue px-1.5 text-[10px] leading-[1.5] font-extrabold text-paper">
              Dec 5
            </span>
          }
        >
          event
        </Item>
        {ring && (
          <Item
            mark={
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                <circle
                  cx="8"
                  cy="8"
                  r="6.5"
                  className="map-ring is-yours"
                  strokeDasharray="3 2.5"
                />
              </svg>
            }
          >
            50 miles from you
          </Item>
        )}
      </ul>
      {/* PROTOTYPE: the switch between the dots and the shading (merged spec 7.1). */}
      <p
        className="flex rounded-control border border-line-strong bg-paper p-0.5 font-bold"
        data-testid="map-switch"
      >
        <Link
          href={dots}
          scroll={false}
          className={choice(!shading)}
          aria-current={shading ? undefined : 'true'}
          data-testid="show-dots"
        >
          Dots
        </Link>
        <Link
          href={shades}
          scroll={false}
          className={choice(shading)}
          aria-current={shading ? 'true' : undefined}
          data-testid="shade-toggle"
        >
          Shading
        </Link>
      </p>
    </div>
  )
}
