'use client'

import { useState, type ReactNode } from 'react'
import { Choice, TagPicker } from './form'
import { Icon } from './icon'
import { button, Empty } from './ui'

/**
 * People with their two filters, which work in the browser: interests (whoever has any of
 * those picked) and the least hours a week. The one client component: it holds what is picked
 * and shows the rows that pass. A row itself is rendered by the page, like everything else.
 * In the hub the filters would be a form that the server answers. On a phone they are folded
 * behind "Filters", so that the first screen shows people.
 */
export function PeopleFilter({
  tags,
  hours,
  people,
}: {
  /** The interests to pick from: value and label, in their order. */
  tags: Record<string, string>
  /** The choices of hours, least first, by their number from 0, which a person's `hours` is too. */
  hours: Record<number, string>
  people: { id: string; interests: readonly string[]; hours: number; row: ReactNode }[]
}) {
  const [picked, setPicked] = useState<readonly string[]>([])
  const [least, setLeast] = useState(0)
  const [open, setOpen] = useState(false)
  const shown = people.filter(
    (person) =>
      person.hours >= least &&
      (picked.length === 0 || person.interests.some((tag) => picked.includes(tag))),
  )
  return (
    <>
      <button
        type="button"
        className={`${button.small} mb-3 sm:hidden`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-testid="filters-toggle"
      >
        Filters <Icon name={open ? 'up' : 'down'} />
      </button>
      <form
        className={`${open ? 'flex' : 'hidden'} flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:flex sm:p-6`}
        // A browser that fills a reloaded form in again would show picks that filter nothing.
        autoComplete="off"
        onSubmit={(event) => event.preventDefault()}
        onChange={(event) => {
          const form = new FormData(event.currentTarget)
          setPicked(form.getAll('interests').map(String))
          setLeast(Number(form.get('hours')))
        }}
        data-testid="filters"
      >
        <TagPicker name="interests" legend="Interests" tags={tags} testId="filter-interests" />
        <Choice
          name="hours"
          legend="Hours a week"
          options={hours}
          defaultValue="0"
          testId="filter-hours"
        />
      </form>
      <p className="mb-2 text-[15px] text-muted sm:mt-6" data-testid="people-count">
        {shown.length < people.length && `${shown.length} of `}
        {people.length} people
      </p>
      {shown.length > 0 ? (
        <ul className="border-2 border-ink bg-paper" data-testid="people">
          {shown.map((person) => (
            <li
              key={person.id}
              className="relative flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line p-4 first:border-t-0 has-[h3_a:hover]:bg-paper-2 sm:px-5"
              data-testid={`person-${person.id}`}
            >
              {person.row}
            </li>
          ))}
        </ul>
      ) : (
        <Empty testId="nobody">Nobody matches these filters.</Empty>
      )}
    </>
  )
}
