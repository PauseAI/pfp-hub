import type { Person } from '@/data/people'
import { fromOf } from './email'
import { greetingNameOf } from './format'
import { lines, refuse } from './text'

// An email that an admin writes in the hub and sends from there, in their own name: the welcome
// of whoever they accept into the hub (the vault's item `make the hub's acceptance email a
// personal welcome from the admin who accepted`, Spec 2 and 3). Its page shows it as it goes
// (`EmailDraft` in components/email-draft.tsx), its text is one field of plain text, and it goes
// as an admin's email (`AdminEmail` in emails/layout.tsx), with what the hub adds below it.

/**
 * Whom it comes from, and where replies go (Spec 3 there): from the admin by first name at the
 * hub's address, "Matilda from People for a Pause" (`greetingNameOf`; CLAUDE.md, rule 8), or as
 * the hub where their name gives none; replies to the address they sign in with.
 */
export function senderOf(admin: Pick<Person, 'name' | 'email'>): { from: string; replyTo: string } {
  return { from: fromOf(greetingNameOf(admin.name)), replyTo: admin.email }
}

/** The line its field begins with: whom it is to, by first name where `greetingNameOf` takes it. */
export function greetingOf(name: string): string {
  const first = greetingNameOf(name)
  return first ? `Hi ${first},` : 'Hi,'
}

// A slot to fill in: square brackets around what stands in for it, within a line ("[your
// role]"). Read once: from each `[` up to the next bracket or line break, no further.
const SLOT = /\[[^[\]\n]*\]/g

/** How a reason names the slots that are left: the first three, each of 60 characters at most. */
function named(slots: string[]): string {
  const shown = slots.slice(0, 3).map((slot) => {
    const characters = Array.from(slot)
    return characters.length > 60 ? `${characters.slice(0, 58).join('')}…]` : slot
  })
  return `${shown.join(', ')}${slots.length > 3 ? ` and ${slots.length - 3} more` : ''}`
}

/**
 * Its text as its field sends it: plain, with its line breaks, at most one empty line in a row
 * (`lines`). Null where it is empty, and, with `slots`, where a slot in square brackets is left in
 * it, which an admin's own welcome text keeps for what differs per applicant, so that none
 * reaches a volunteer (Spec 3 there). `why` says why not.
 */
export function readEmailText(form: FormData, why: string[], slots = false): string | null {
  const text = lines(form.get('text'))
  const left = slots ? [...new Set(text.match(SLOT) ?? [])] : []
  const refused = refuse(why, [
    text === '' && 'The text is empty.',
    left.length > 0 &&
      `${left.length === 1 ? 'A slot is' : 'Slots are'} left to fill in or delete: ${named(left)}.`,
  ])
  return refused ? null : text
}
