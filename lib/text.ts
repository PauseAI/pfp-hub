import { firstOf } from './format'

// What people type reaches the database as sound text: no control characters, no broken code
// points. Anything that is not text (a missing field, an uploaded file) counts as empty.
// Each of these reads its text once, however long it is: a pattern that tries again from every
// place in a long run of spaces would hold up the whole server for one request.

const sound = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).toWellFormed() : ''

/**
 * A form's reader lists its checks, each a reason to refuse the form or `false` (`null`) where
 * it holds: `refuse` says in `why` each that is one, and whether there was any.
 */
export function refuse(why: string[], reasons: (string | false | null)[]): boolean {
  const said = reasons.filter((reason) => typeof reason === 'string')
  why.push(...said)
  return said.length > 0
}

/**
 * How many characters a name has at most: of a person, of a group (a team, a local circle, a
 * project, a template, the vacancy) and of a team's role (Simon, 2026-12-01: "Names shouldn't be
 * that long"; from 2026-11-29 a name had no limit). Lists sort by them, which the database does
 * in a time that grows with the square of two names' length where they have no letters (README,
 * Publishing 15.5), and emails say them, in their subjects too. Characters are code points, as
 * Postgres counts them: an emoji is one. A form refuses a longer name, and comes back as it was
 * typed; `data/` refuses it too, whatever the form.
 */
export const NAME_MAX = 100

/** Whether a name is longer than a name may be (`NAME_MAX`); no name is not. */
export function nameTooLong(name: string | null | undefined): boolean {
  return typeof name === 'string' && firstOf(name, NAME_MAX) !== name
}

/** Why a form that holds a name longer than `NAME_MAX` is refused. */
export const NAME_TOO_LONG = `The name is longer than ${NAME_MAX} characters.`

/** One line: every run of white space and control characters becomes one space. */
export function oneLine(value: unknown): string {
  return sound(value)
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
}

/** Several lines: the line breaks stay, at most one empty line in a row. */
export function lines(value: unknown): string {
  return sound(value)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(oneLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * A text in markdown, as a lead or the core team writes it in Manage: but for the empty lines
 * before and after it, it stays as it was typed (a list within a list is indented, two spaces
 * end a line).
 */
export function markdown(value: unknown): string {
  const typed = sound(value)
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]+/gu, ' ')
    .split('\n')
  let first = 0
  let end = typed.length
  while (first < end && !typed[first].trim()) first++
  while (end > first && !typed[end - 1].trim()) end--
  return typed.slice(first, end).join('\n')
}
