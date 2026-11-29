import Link from 'next/link'
import type { ReactNode } from 'react'
import { shadeFill, shareLabel, type Scale } from '@/lib/map'

// Below the map: what its marks are, and the switch between the two ways it shows the members
// (the vault's task "add a events and groups map", Spec, The map, 4), dots or shading, which
// the legend follows: with the shading it is the scale, with the value at each end. On a
// desktop it stays at the foot of the window where an announcement above the map pushes the
// map's own foot below it.

function Item({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {mark}
      {children}
    </li>
  )
}

/**
 * `shading`: which of the two the map shows, and `scale` what its fills run between; `dots`
 * and `shades` are this view's address with each. `you`: the viewer has a ZIP code, so the map
 * has their mark; `ring`: a point's view, which has the ring.
 */
export function MapKey({
  shading,
  scale,
  dots,
  shades,
  you,
  ring,
}: {
  shading: boolean
  scale: Scale | null
  dots: string
  shades: string
  you: boolean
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
          <li
            className="inline-flex items-center gap-2 whitespace-nowrap"
            data-testid="shade-scale"
          >
            {scale ? (
              <>
                <span data-testid="shade-least">{shareLabel(scale.least)}</span>
                <span
                  className="h-3.5 w-24 rounded-[3px] border border-line-strong"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${shadeFill(0)}, ${shadeFill(1)})`,
                  }}
                  aria-hidden="true"
                />
                <span data-testid="shade-most">{shareLabel(scale.most)}</span>
              </>
            ) : (
              <span
                className="h-3.5 w-24 rounded-[3px] border border-line-strong bg-paper"
                aria-hidden="true"
              />
            )}
            members per million residents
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
            members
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
        {you && (
          <Item
            mark={
              <span className="rounded-tag bg-ink px-1.5 text-[10px] leading-[1.5] font-extrabold text-paper">
                You
              </span>
            }
          >
            where you are
          </Item>
        )}
        {ring && (
          <Item
            mark={
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                <circle cx="8" cy="8" r="6.5" className="map-ring" />
              </svg>
            }
          >
            50 miles
          </Item>
        )}
      </ul>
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
