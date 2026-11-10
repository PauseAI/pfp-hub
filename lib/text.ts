// What people type reaches the database as sound text: no control characters, no broken code
// points. Anything that is not text (a missing field, an uploaded file) counts as empty.
// Each of these reads its text once, however long it is: a pattern that tries again from every
// place in a long run of spaces would hold up the whole server for one request.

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
    .split('\n')
    .map(oneLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * A text in markdown, as a lead or the core team writes it in Manage: but for the empty lines
 * before and after it, it stays as it was typed (a list within a list is indented, two spaces
 * end a line). Never longer than what was typed, so that a text the browser let through for
 * its length is not refused here.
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
