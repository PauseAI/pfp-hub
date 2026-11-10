// What people type reaches the database as sound text: no control characters, no broken code
// points. Anything that is not text (a missing field, an uploaded file) counts as empty.

const sound = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).toWellFormed() : ''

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
    .replace(/[^\S\n]+|[^\P{Cc}\n]+/gu, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
