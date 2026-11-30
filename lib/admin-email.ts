import type { FeedbackReply } from '@/data/feedback'
import type { Person } from '@/data/people'
import { FeedbackReplyEmail, feedbackReplySubject } from '@/emails/feedback'
import { EmailError, fromOf, sendEmail } from './email'
import { dayOf, greetingNameOf } from './format'
import { lines, refuse } from './text'

// An email that an admin writes in the hub and sends from there, in their own name: the welcome
// of whoever they accept into the hub (the vault's item `make the hub's acceptance email a
// personal welcome from the admin who accepted`, Spec 2 and 3; `tellOfAcceptance` in
// lib/hub.ts, with the other emails of the way in), and the reply to a piece of feedback (the
// vault's item `let admins reply to feedback by email from the hub`, whose Spec 5 asks for these
// same parts; `tellOfReply`). Its page shows it as it goes (`EmailDraft` in
// components/email-draft.tsx), its text is one field of plain text, and it goes as an admin's
// email (`AdminEmail` in emails/layout.tsx), with what the hub adds below it. Unlike every other
// email of the hub it is sent before the response, and its page says what became of it
// (`handOver`; CLAUDE.md, Manage and the admins' one list, 6).

/**
 * What became of an email that an admin wrote, handed to the transport: it went (`sent`, also
 * where Resend sent under its key before, with another body: an earlier press of the same
 * form, or of the same acceptance), it did not (`refused`), or nothing says whether it did
 * (`unknown`: no answer came, or its key was being sent at that moment).
 */
export type Outcome = 'sent' | 'refused' | 'unknown'

/**
 * Builds and hands over an admin's email (`send`) and says what became of it, by `EmailError`'s
 * outcome: whatever fails before the transport has it, or what the transport throws without
 * saying how, did not go (`EmailTransport`). Logged, by `what`, where it did not plainly go.
 */
export async function handOver(what: string, send: () => Promise<void>): Promise<Outcome> {
  try {
    await send()
    return 'sent'
  } catch (error) {
    const outcome = error instanceof EmailError ? error.outcome : 'refused'
    if (outcome === 'sent') return 'sent'
    console.error(`${what} could not be sent (${outcome})`, error)
    return outcome === 'refused' ? 'refused' : 'unknown'
  }
}

/**
 * Whom it comes from, and where replies go (the welcome's Spec 3 and 7, the reply's Spec 2): from
 * the admin by first name, "Matilda from People for a Pause" (`greetingNameOf`; CLAUDE.md, rule
 * 8), at their own address where the hub can send from it and else at the hub's (`fromOf`), or
 * as the hub where their name gives none; replies to the address they sign in with.
 */
export function senderOf(admin: Pick<Person, 'name' | 'email'>): { from: string; replyTo: string } {
  return { from: fromOf(greetingNameOf(admin.name), admin.email), replyTo: admin.email }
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
 * (`lines`). Null where it is empty, where it says no more than `draft`, what its page put in
 * (a reply's greeting and the admin's name: `replyDraft`), and, with `slots`, where a slot in
 * square brackets is left in it, which an admin's own welcome text keeps for what differs per
 * applicant, so that none reaches a volunteer (the welcome's Spec 3). `why` says why not.
 */
export function readEmailText(
  form: FormData,
  why: string[],
  { slots = false, draft }: { slots?: boolean; draft?: string } = {},
): string | null {
  const text = lines(form.get('text'))
  const left = slots ? [...new Set(text.match(SLOT) ?? [])] : []
  const refused = refuse(why, [
    text === '' && 'The text is empty.',
    text !== '' &&
      draft !== undefined &&
      text === lines(draft) &&
      'Nothing is written between the greeting and your name.',
    left.length > 0 &&
      `${left.length === 1 ? 'A slot is' : 'Slots are'} left to fill in or delete: ${named(left)}.`,
  ])
  return refused ? null : text
}

/**
 * The field of a reply to a piece of feedback, as its page opens it (the reply's Spec 1): the
 * greeting of whoever wrote it, room to write, and the admin's first name.
 */
export function replyDraft(writer: string, admin: string): string {
  return [greetingOf(writer), '', greetingNameOf(admin) ?? ''].join('\n\n')
}

/**
 * Sends an admin's reply to a piece of feedback (the reply's Spec 2): `text`, as they wrote it,
 * and below it what the writer wrote, with its day; from the admin, replies to them. `key` is
 * the one its form was opened with, so that a form sent twice sends one email (Resend's
 * idempotency key). Says what became of it (`handOver`): the action notes the reply only where
 * it went.
 */
export function tellOfReply(
  { writer, text: wrote, createdAt }: FeedbackReply,
  admin: Person,
  text: string,
  key: string,
): Promise<Outcome> {
  return handOver('[feedback] the reply', () =>
    sendEmail({
      to: writer.email,
      ...senderOf(admin),
      subject: feedbackReplySubject,
      body: FeedbackReplyEmail({ text, wrote, day: dayOf(createdAt) }),
      idempotencyKey: `feedback-reply/${key}`,
    }),
  )
}
