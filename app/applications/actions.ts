'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import {
  decideRequest,
  listPastApplications,
  setWelcomeText,
  type RequestDecision,
} from '@/data/hub'
import { decide as decideApplication } from '@/data/memberships'
import { decideGroupRequest } from '@/data/requests'
import { welcomeText } from '@/emails/hub'
import { readEmailText } from '@/lib/admin-email'
import { notifyApplicant } from '@/lib/applications'
import { syncGroupLogged, syncRolesLogged } from '@/lib/discord'
import { greetingNameOf } from '@/lib/format'
import { emailNearby, tellOfAcceptance, tellOfDecision, tellOfGroupDecision } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { acceptPath, WELCOME_PATH } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The admins' decisions in their one list (the project ",create hub v2", Spec 7, 9, 14.3, 15,
// 19): on applications to the hub, whose Accept sends the admin's welcome from its own page,
// and requests to become a member; on requests to list a project and a community's application
// to become a local group; and on applications to lead a local group; and an admin's own text of
// that welcome. Who may decide is the data-access module's (rules 13, 23, 26, 47 and 48): for
// anybody else nothing changes, and the list is not found. Each decision is told to the person
// after the response, but an acceptance into the hub, whose welcome goes before it and whose
// admin is told what became of it; none is undone here (Spec 19).

/**
 * Accept or Reject (Decline) of a request, of a person's or of a project's or a team's: its
 * id says which. A project that is listed gets its Discord role and channel (Spec 17). An
 * application to the hub is accepted from the page of its welcome alone (`acceptAndSend`):
 * this Accept takes none (`decideRequest`), and leads back to the list, where it waits. A
 * community made a local group is emailed to the members within 50 miles (rule 64), which the
 * list then says.
 */
async function decide(formData: FormData, status: 'accepted' | 'rejected'): Promise<never> {
  const person = await requireInHub()
  const id = oneLine(formData.get('request'))
  const decision = await decideRequest(person, id, status)
  if (decision) after(() => tellOfDecision(decision))
  const ofGroup = decision ? null : await decideGroupRequest(person, id, status)
  if (ofGroup) after(() => tellOfGroupDecision(ofGroup))
  if (ofGroup && status === 'accepted') after(() => syncGroupLogged(ofGroup.group.id))
  const emailed =
    ofGroup?.status === 'accepted' && ofGroup.kind === 'local_group'
      ? await emailNearby(person, ofGroup.group.id)
      : 0
  revalidatePath('/', 'layout')
  redirect(emailed > 0 ? `/applications?emailed=${emailed}` : '/applications')
}

/** Accept: a trial member is a member; a project is listed; a community is a local group. */
export async function acceptRequest(formData: FormData): Promise<void> {
  await decide(formData, 'accepted')
}

/** Why "Accept and send" sent nothing where the application no longer waits. */
const DECIDED = 'This application no longer waits.'

/**
 * What the page of an Accept says below its headline (`UNSENT` there) where the acceptance stands
 * and its welcome did not go, or may not have: whom to send it to, by hand.
 */
function sendItYourself(
  outcome: 'refused' | 'unknown',
  { name, email }: RequestDecision['person'],
) {
  const accepted = `${name || email} is accepted.`
  return outcome === 'refused'
    ? `${accepted} Send it yourself to ${email}:`
    : `${accepted} If they don’t have it, send it yourself to ${email}:`
}

/**
 * "Accept and send", of the page that Accept of an application to the hub opens (the vault's
 * item `make the hub's acceptance email a personal welcome from the admin who accepted`, Spec 2
 * and 3): it accepts as Accept did, a trial member from now, and sends them the text as the admin
 * typed it, from that admin, before it answers (`tellOfAcceptance`). A text that is empty, or that
 * has a slot in square brackets left, comes back as it was typed, with why (`readEmailText`), and
 * so does one whose application waits no more. Sent again by the admin whose acceptance stands
 * (a press that arrives twice, a tab that stood open), it tries the welcome again under that
 * acceptance's key, which Resend sends once. Where it did not go, or may not have, the
 * acceptance stands all the same (Spec 7, 19: nothing is undone), and the page says so, with
 * the text to copy and the applicant's address (`?unsent=`).
 */
export async function acceptAndSend(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const text = readEmailText(formData, why, { slots: true })
  if (text === null) return sendBack(person, formData, why)
  const id = oneLine(formData.get('request'))
  let decision = await decideRequest(person, id, 'accepted', 'hub')
  if (!decision) {
    const past = await listPastApplications(person)
    const own = past?.find((one) => one.id === id && one.decidedBy?.id === person.id)
    if (own?.status !== 'accepted' || !own.decidedAt) {
      return sendBack(person, formData, [past ? DECIDED : NO_LONGER])
    }
    decision = { id, kind: 'hub', status: 'accepted', person: own.user, decidedAt: own.decidedAt }
  }
  const { person: applicant } = decision
  // In the hub from here on: the Discord roles of what they were in before it begin (rule 15).
  after(() => syncRolesLogged(applicant.id))
  revalidatePath('/', 'layout')
  const outcome = await tellOfAcceptance(decision, person, text)
  if (outcome !== 'sent') {
    const said = [sendItYourself(outcome, applicant)]
    return sendBack(person, formData, said, `${acceptPath(id)}&unsent=${outcome}`)
  }
  redirect('/applications')
}

/**
 * Save, of an admin's own welcome text (Spec 4 there): theirs from now on, slots in square
 * brackets and all. The standard text as it stands is no text of their own: they keep it, as it
 * changes. One that is empty comes back, with why.
 */
export async function saveWelcomeText(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const text = readEmailText(formData, why)
  if (text === null) return sendBack(person, formData, why)
  const own = text === welcomeText(greetingNameOf(person.name)) ? null : text
  if (!(await setWelcomeText(person, own))) return sendBack(person, formData, [NO_LONGER])
  revalidatePath('/', 'layout')
  redirect(`${WELCOME_PATH}?saved=1`)
}

/** "Use the standard text": an admin's own text is gone, and theirs is the standard text again. */
export async function toStandardText(formData: FormData): Promise<void> {
  const person = await requireInHub()
  if (!(await setWelcomeText(person, null))) return sendBack(person, formData, [NO_LONGER])
  revalidatePath('/', 'layout')
  redirect(`${WELCOME_PATH}?saved=1`)
}

/** Reject, and Decline: nothing changes, and they may apply, or ask, again. */
export async function rejectRequest(formData: FormData): Promise<void> {
  await decide(formData, 'rejected')
}

/**
 * Accept or Reject of an application to lead a local group (rule 13; Spec 15): Accept emails
 * "let's set up a call" in the admin's name and changes nothing in the hub. What was decided
 * stands in its Manage, with Undo.
 */
async function decideLead(formData: FormData, status: 'member' | 'rejected'): Promise<never> {
  const person = await requireInHub()
  const decision = await decideApplication(person, oneLine(formData.get('application')), status)
  if (decision) after(() => notifyApplicant(decision))
  revalidatePath('/', 'layout')
  redirect('/applications')
}

export async function acceptLead(formData: FormData): Promise<void> {
  await decideLead(formData, 'member')
}

export async function rejectLead(formData: FormData): Promise<void> {
  await decideLead(formData, 'rejected')
}
