import { useEffect, useState, type ReactNode } from 'react'
import { loadFonts } from '@/lib/materials/fonts'
import type { LintIssue } from '@/lib/materials/lint'

// What the materials maker's and the QR code generator's controls are built from, in the look of
// components/form.tsx, which a client component cannot import (CLAUDE.md, Layout, 7).

export const LABEL = 'text-[17px] font-bold'
export const INPUT = 'input-box w-full px-3 py-2.5 leading-[1.45]'
/** A small action that should not draw the eye: Remove, Clear. */
export const QUIET = 'cursor-pointer text-[15px] font-semibold underline'

/** One part of the controls, under its heading: Format, Layout, Style… */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <h2 className="text-[20px] leading-tight font-extrabold tracking-[-0.02em]">{title}</h2>
      {children}
    </section>
  )
}

/** A labelled field; `optional` says "(optional)" beside the label (CLAUDE.md, rule 5). */
export function Field({
  id,
  label,
  optional = false,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children}
    </div>
  )
}

/** "n / max" once a field is 80% full, so whoever types knows why typing stops. */
export function CharCount({ value, max }: { value: string; max?: number }) {
  if (!max || value.length < max * 0.8) return null
  return (
    <span
      className={`self-end text-[13px] ${value.length >= max ? 'font-bold text-red' : 'text-muted'}`}
      aria-live="polite"
    >
      {value.length} / {max}
    </span>
  )
}

/** One of several, as the hub's chips (components/form.tsx, `Choice`), for a choice that redraws at once. */
export function Chips<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string
  legend: string
  options: readonly { id: T; label: ReactNode }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-2" data-testid={`${name}-choice`}>
        {options.map((option) => (
          <label
            key={option.id}
            className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3.5 py-[9px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
          >
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={option.id === value}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A box to tick, its label beside it, as components/form.tsx has it. */
export function Tick({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 font-semibold">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 flex-none accent-ink"
      />
      {children}
    </label>
  )
}

/** The automatic checks of a design, beside its downloads: what to fix before printing or posting. */
export function Checks({ issues }: { issues: LintIssue[] }) {
  return (
    <div className="panel px-4 py-3 text-[15px]" role="status" data-testid="checks">
      <p className="font-bold">Checks</p>
      {issues.length === 0 ? (
        <p className="mt-1 text-muted">✓ No problems found.</p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {issues.map((issue) => (
            <li key={issue.id} className={issue.level === 'warn' ? 'font-semibold' : 'text-muted'}>
              <span aria-hidden="true" className={issue.level === 'warn' ? 'text-red' : ''}>
                {issue.level === 'warn' ? '⚠ ' : 'ℹ '}
              </span>
              {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A line that says how something went: a download that failed, a file that could not be read. */
export function Status({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="status">
      {children}
    </p>
  )
}

/** A file to pick, as a button: a photo or a logo, which stays in the browser. */
export function FilePick({
  label,
  accept,
  onFile,
}: {
  label: string
  accept: string
  onFile: (file: File) => void
}) {
  return (
    <label className="inline-flex min-h-9 w-fit cursor-pointer items-center justify-center gap-2 rounded-control border border-line-strong bg-paper px-3 py-1 text-[15px] font-bold text-ink hover:border-ink hover:bg-paper-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue">
      {label}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

/** Loads the designs' fonts (lib/materials/fonts.ts): a canvas draws only with fonts that have loaded. */
export function useFonts(): 'loading' | 'ready' | 'failed' {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    let live = true
    loadFonts().then(
      () => live && setState('ready'),
      () => live && setState('failed'),
    )
    return () => {
      live = false
    }
  }, [])
  return state
}
