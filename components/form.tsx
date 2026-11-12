import { useId, type ComponentProps, type ReactNode } from 'react'
import { mark } from '@/lib/manage'

// The pieces of the hub's forms: a card, labelled fields, a row of buttons. A form is a plain
// `<form action={serverAction}>` and works without JavaScript; what a field may hold is told
// to the browser here (required, maxLength, pattern, type) and checked again by the action.

const LABEL = 'text-[17px] font-bold'
const INPUT =
  'w-full border-2 border-ink bg-white px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none'

/** The frame of a form; `notice` says why it came back, marked in red. */
export function FormCard({
  action,
  notice,
  testId,
  children,
}: {
  action: (formData: FormData) => Promise<void>
  notice?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form
      action={action}
      className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6"
      data-testid={testId}
    >
      {notice && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {notice}
        </p>
      )}
      {children}
    </form>
  )
}

/** A form's last row: its buttons, and to the right a link (`ml-auto`). */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

/**
 * What a form shows when it is opened, as marks: its action then writes only the fields its
 * user changed (`changed` in lib/manage.ts), and takes back nothing that another has saved
 * while the form stood open.
 */
export function Marks({ of }: { of: Record<string, string | number | boolean | null> }) {
  return Object.entries(of).map(([field, value]) => (
    <input key={field} type="hidden" name={`was.${field}`} value={mark(value)} />
  ))
}

type Field = { name: string; label: string; defaultValue: string }

/** For a `pattern`: something besides spaces, which `required` alone does not ask for. */
export const NOT_BLANK = '.*\\S.*'

/** What stands between a label and its field, where a field needs a word (CLAUDE.md, rule 5). */
function Note({ of, children }: { of: string; children: ReactNode }) {
  return (
    <p className="text-[15px] text-muted" data-testid={`${of}-note`}>
      {children}
    </p>
  )
}

/**
 * One line. `before` stands in front of the field: the part of an address that is given.
 * `note` stands between the label and the field, where a field is filled in only by
 * exception: what there is without it (Manage's Discord channel, its application questions).
 */
export function TextField({
  name,
  label,
  defaultValue,
  before,
  note,
  ...input
}: Field & { before?: string; note?: ReactNode } & Pick<
    ComponentProps<'input'>,
    'type' | 'required' | 'autoComplete' | 'inputMode' | 'pattern' | 'maxLength' | 'min' | 'max'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {note && <Note of={name}>{note}</Note>}
      <div className="flex items-center gap-2">
        {before && <span className="flex-none text-muted">{before}</span>}
        <input id={id} name={name} defaultValue={defaultValue} className={INPUT} {...input} />
      </div>
    </div>
  )
}

/**
 * Several lines; it grows with its text where the browser can do that. `note` as above, or
 * the examples asked for under the onboarding's question of work. `optional` says so beside
 * the label.
 */
export function TextArea({
  name,
  label,
  defaultValue,
  rows = 5,
  note,
  optional,
  testId,
  ...textarea
}: Field & { rows?: number; note?: ReactNode; optional?: boolean; testId?: string } & Pick<
    ComponentProps<'textarea'>,
    'required' | 'maxLength'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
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
  defaultChecked,
  testId,
  className = '',
}: {
  name: string
  label: string
  defaultChecked: boolean
  testId: string
  className?: string
}) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 ${LABEL} ${className}`}>
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="size-5 accent-ink"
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
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  options: Record<string, string>
  defaultValue: string | null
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
              required
              defaultChecked={value === defaultValue}
              className="size-5 accent-blue"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
