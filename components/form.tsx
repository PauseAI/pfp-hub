import { useId, type ComponentProps, type ReactNode } from 'react'
import { mark } from '@/lib/manage'
import { Icon } from './icon'

// The pieces of the hub's forms: a card, labelled fields, a row of buttons. A form is a plain
// `<form action={serverAction}>` and works without JavaScript; what a field may hold is told
// to the browser here (required, maxLength, pattern, type) and checked again by the action.

const LABEL = 'text-[17px] font-bold'
const INPUT = 'input-box w-full px-3 py-2.5 leading-[1.45]'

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
      className="flex flex-col gap-5 panel p-[18px] sm:p-6"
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

/** `optional` says so beside the label: a field that may stay empty. */
type Field = { name: string; label: string; defaultValue: string; optional?: boolean }

function Optional() {
  return <span className="font-normal text-muted"> (optional)</span>
}

/** For a `pattern`: something besides spaces, which `required` alone does not ask for. */
export const NOT_BLANK = '.*\\S.*'

/**
 * A line of small print: between a label and its field, where a field needs a word, or below
 * a box to tick (CLAUDE.md, rule 5).
 */
export function Note({ of, children }: { of: string; children: ReactNode }) {
  return (
    <p className="text-[15px] text-muted" data-testid={`${of}-note`}>
      {children}
    </p>
  )
}

/**
 * One line. `before` stands in front of the field: the part of an address that is given;
 * `after` behind it: the part of a name that is given ("for a Pause" behind a group's town).
 * `note` stands between the label and the field, where a field is filled in only by
 * exception: what there is without it (Manage's Discord channel, its application questions).
 */
export function TextField({
  name,
  label,
  defaultValue,
  optional,
  before,
  after,
  note,
  ...input
}: Field & { before?: string; after?: string; note?: ReactNode } & Pick<
    ComponentProps<'input'>,
    'type' | 'required' | 'autoComplete' | 'inputMode' | 'pattern' | 'maxLength' | 'min' | 'max'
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
        {after && <span className="flex-none text-muted">{after}</span>}
      </div>
    </div>
  )
}

/**
 * Beside the label of a field whose text is markdown (rendered by components/markdown.tsx): a
 * small icon whose hover and focus show the basics (the project ",create hub v2", Spec 14.5;
 * CLAUDE.md, rule 5). No script: the line shows while the icon, its peer, is hovered or has the
 * focus, which a tap gives it too.
 */
function MarkdownHint() {
  const id = useId()
  const code = 'font-mono text-[13px]'
  return (
    <>
      <span
        tabIndex={0}
        aria-label="Markdown"
        aria-describedby={id}
        className="peer inline-flex cursor-help text-muted hover:text-ink focus:text-ink focus:outline-none"
        data-testid="markdown-hint"
      >
        <Icon name="info" />
      </span>
      <span
        role="tooltip"
        id={id}
        className="invisible absolute top-full left-0 z-20 mt-1 max-w-full panel px-3 py-2 shadow-lg text-[15px] font-normal text-ink peer-hover:visible peer-focus:visible"
        data-testid="markdown-basics"
      >
        Markdown: <code className={code}>**bold**</code>, <code className={code}>*italic*</code>,{' '}
        <code className={code}>[a link](https://…)</code>, <code className={code}>- a list</code>,{' '}
        <code className={code}>## a heading</code>
      </span>
    </>
  )
}

/**
 * Several lines; it grows with its text where the browser can do that. `note` as above, or
 * a line the application names (P 11.3). `markdown`: its text is markdown, which the icon
 * beside its label says (`MarkdownHint`).
 */
export function TextArea({
  name,
  label,
  defaultValue,
  rows = 5,
  note,
  optional,
  markdown,
  testId,
  ...textarea
}: Field & { rows?: number; note?: ReactNode; markdown?: boolean; testId?: string } & Pick<
    ComponentProps<'textarea'>,
    'required' | 'maxLength'
  >) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5" data-field={name}>
      <div className="relative flex items-center gap-2">
        <label htmlFor={id} className={LABEL}>
          {label}
          {optional && <Optional />}
        </label>
        {markdown && <MarkdownHint />}
      </div>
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

/** One of a few: radio buttons in a row, each a box of its own; `hidden` while it is settled. */
export function Choice({
  name,
  legend,
  options,
  defaultValue,
  hidden,
  testId,
}: {
  name: string
  legend: string
  /** Value and label, in the order they stand. */
  options: Record<string, string>
  defaultValue: string | null
  hidden?: boolean
  testId: string
}) {
  return (
    <fieldset hidden={hidden}>
      <legend className={`${LABEL} mb-2`}>{legend}</legend>
      <div className="flex flex-wrap gap-2" data-testid={testId}>
        {Object.entries(options).map(([value, label]) => (
          <label
            key={value}
            className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3.5 py-[9px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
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

/**
 * Any of several, as tags to pick: each a box to tick that shows as a tag, ink once picked.
 * Ink, because a form may hold many picked tags, and they should tip no screen's balance of
 * red and blue. That at least one is picked the browser cannot ask for: the action does.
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
            className="relative inline-flex cursor-pointer items-center rounded-full border-2 border-line bg-paper px-3 py-1.5 text-[15px] font-semibold hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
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
