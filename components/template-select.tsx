'use client'

import { useRouter } from 'next/navigation'
import { useId } from 'react'
import { INPUT, LABEL } from './form'

/**
 * "Create from template", the first field of the form that creates a project. Each choice is a
 * page of its own, with the form filled in from that template, so picking one opens its page.
 * A client component for that alone; in the hub the form would fill itself in.
 */
export function TemplateSelect({
  current,
  options,
}: {
  /** The template the form at hand is filled in from; '' for none. */
  current: string
  /** Value, label and the page that has the form filled in from it, in their order. */
  options: { value: string; label: string; href: string }[]
}) {
  const router = useRouter()
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field="template">
      <label htmlFor={id} className={LABEL}>
        Create from template
      </label>
      <select
        id={id}
        name="template"
        value={current}
        onChange={(event) =>
          router.push(options.find((option) => option.value === event.target.value)!.href)
        }
        className={`${INPUT} cursor-pointer`}
        data-testid="template"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
