import { useId, type ComponentProps, type ReactNode } from 'react'

// The pieces of the hub's forms: a card, labelled fields, a row of buttons. In the prototype no
// form sends anything: its fields can be filled in, and its button is an `Act`
// (components/mock.tsx). So the card is no <form>, which Enter would send.

export const LABEL = 'text-[17px] font-bold'
export const INPUT =
  'w-full border-2 border-ink bg-white px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none'
export const FORM_CARD = 'flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6'

/** The frame of a form. */
export function FormCard({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div className={FORM_CARD} data-testid={testId}>
      {children}
    </div>
  )
}

/** A form's last row: its buttons, and to the right a link (`ml-auto`). */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

/** `optional` says so beside the label: a field that may stay empty. */
type Field = { name: string; label: string; defaultValue?: string; optional?: boolean }

function Optional() {
  return <span className="font-normal text-muted"> (optional)</span>
}

/** A line of small print: between a label and its field, or below a box to tick. */
export function Note({ of, children }: { of: string; children: ReactNode }) {
  return (
    <p className="text-[15px] text-muted" data-testid={`${of}-note`}>
      {children}
    </p>
  )
}

/**
 * One line. `before` stands in front of the field: the part of a name that is given. `note`
 * stands between the label and the field. `value` and `onChange` are for a client component
 * that follows what is typed.
 */
export function TextField({
  name,
  label,
  defaultValue,
  optional,
  before,
  note,
  ...input
}: Field & { before?: string; note?: ReactNode } & Pick<
    ComponentProps<'input'>,
    | 'type'
    | 'required'
    | 'autoComplete'
    | 'inputMode'
    | 'pattern'
    | 'maxLength'
    | 'min'
    | 'max'
    | 'value'
    | 'onChange'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <Optional />}
      </label>
      {note && <Note of={name}>{note}</Note>}
      <div className="flex items-center gap-2">
        {before && <span className="flex-none text-muted">{before}</span>}
        <input id={id} name={name} defaultValue={defaultValue} className={INPUT} {...input} />
      </div>
    </div>
  )
}

/** Several lines; it grows with its text where the browser can do that. `note` as above. */
export function TextArea({
  name,
  label,
  defaultValue,
  rows = 5,
  note,
  optional,
  testId,
  ...textarea
}: Field & { rows?: number; note?: ReactNode; testId?: string } & Pick<
    ComponentProps<'textarea'>,
    'required' | 'maxLength'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <Optional />}
      </label>
      {note && <Note of={name}>{note}</Note>}
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        className={`${INPUT} field-sizing-content resize-y`}
        // `rows` no longer counts where the field grows with its text: its height when empty.
        style={{ minHeight: `calc(${rows} * 1.45em + 24px)` }}
        data-testid={testId}
        {...textarea}
      />
    </div>
  )
}

/** A box to tick, its label beside it. `className` places it. */
export function CheckBox({
  name,
  label,
  defaultChecked = false,
  required,
  testId,
  className = '',
}: {
  name: string
  label: string
  defaultChecked?: boolean
  required?: boolean
  testId: string
  className?: string
}) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 ${LABEL} ${className}`}>
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        required={required}
        className="size-5 flex-none accent-ink"
        data-testid={testId}
      />
      {label}
    </label>
  )
}

/** One of a few: radio buttons in a row, each a box of its own. */
export function Choice({
  name,
  legend,
  options,
  defaultValue,
  required,
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  options: Record<string, string>
  defaultValue?: string
  required?: boolean
  testId: string
}) {
  return (
    <fieldset>
      <legend className={`${LABEL} mb-2`}>{legend}</legend>
      <div className="flex flex-wrap gap-2" data-testid={testId}>
        {Object.entries(options).map(([value, label]) => (
          <label
            key={value}
            className="inline-flex cursor-pointer items-center gap-2 border-2 border-line bg-white px-3.5 py-[9px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
          >
            <input
              type="radio"
              name={name}
              value={value}
              defaultChecked={value === defaultValue}
              required={required}
              className="size-5 flex-none accent-blue"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Any of several, as tags to pick: each a box to tick that shows as a tag, ink once picked.
 * Ink, because a form may hold many picked tags, and they should tip no screen's balance of
 * red and blue.
 */
export function TagPicker({
  name,
  legend,
  tags,
  picked = [],
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  tags: Record<string, string>
  picked?: readonly string[]
  testId: string
}) {
  return (
    <fieldset>
      <legend className={`${LABEL} mb-2`}>{legend}</legend>
      <div className="flex flex-wrap gap-2" data-testid={testId}>
        {Object.entries(tags).map(([value, label]) => (
          <label
            key={value}
            className="relative inline-flex cursor-pointer items-center border-2 border-line bg-white px-3 py-1.5 text-[15px] font-semibold hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
          >
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={picked.includes(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
