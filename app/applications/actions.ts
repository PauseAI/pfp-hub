'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import {
  decideRequest,
  getSharedWelcome,
  listPastApplications,
  setOwnWelcome,
  setSharedWelcome,
  type RequestDecision,
} from '@/data/hub'
import { decide as decideApplication } from '@/data/memberships'
import type { Person } from '@/data/people'
import { decideGroupRequest } from '@/data/requests'
import { readEmailText, readWelcomeTexts } from '@/lib/admin-email'
import { notifyApplicant } from '@/lib/applications'
import { syncGroupLogged, syncRolesLogged } from '@/lib/discord'
import { emailNearby, tellOfAcceptance, tellOfDecision, tellOfGroupDecision } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { acceptPath, WELCOME_PATH } from '@/lib/links'
import { changed } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The admins' decisions in their one list (the project ",create hub v2", Spec 7, 9, 14.3, 15,
// 19): on applications to the hub, whose Accept sends the admin's welcome from its own page,
// and requests to become a member; on requests to list a project and a community's application
// to become a local group; and on applications to lead a local group; and the texts of that
// welcome. Who may decide is the data-access module's (rules 13, 23, 26, 47 and 48): for
// anybody else nothing changes, and the list is not found. Each decision is told to the person
// after the response, but an acceptance into the hub, whose welcome goes before it and whose
// admin is told what became of it; none is undone here (Spec 19).

/**
 * Accept or Reject (Decline) of a request, of a person's or of a project's or a team's: its
 * id says which. A project that is listed gives its members the Discord role it has from
 * before, if any, and gets none (Spec 17). An application to the hub is accepted from the page
 * of its welcome alone (`acceptAndSend`): this Accept takes none (`decideRequest`), and leads
 * back to the list, where it waits. A community made a local group is emailed to the members
 * within `NEARBY_MILES` (rule 64), which the list then says.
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
 * What the welcome email's page sent (the vault's item `make the hub's acceptance email a personal
 * welcome from the admin who accepted`, Spec 9 and 10): the text for everyone, and the admin's own
 * version where they use one (`own` false: it is being turned off, and what it held goes), each
 * saved, slots in square brackets and all, where it was changed since the page opened (`changed`),
 * so that what another admin saved meanwhile stays. One that is empty comes back as it was typed,
 * with why, and so does all of it where the person is no admin.
 */
async function saveTexts(person: Person, formData: FormData, own = true): Promise<void> {
  const why: string[] = []
  const texts = readWelcomeTexts(formData, why, own)
  if (!texts) return sendBack(person, formData, why)
  const changes = changed(texts, formData)
  const saved =
    (changes.shared === undefined || (await setSharedWelcome(person, changes.shared))) &&
    (changes.own === undefined || (await setOwnWelcome(person, changes.own)))
  if (!saved) return sendBack(person, formData, [NO_LONGER])
}

/** Back to the welcome email's page, which says that it saved. */
function savedWelcome(): never {
  revalidatePath('/', 'layout')
  redirect(`${WELCOME_PATH}?saved=1`)
}

/** Save, of the welcome email's page. */
export async function saveWelcome(formData: FormData): Promise<void> {
  const person = await requireInHub()
  await saveTexts(person, formData)
  savedWelcome()
}

/**
 * "Use your own version" (Spec 10): after what was typed is saved, the admin's own version, which
 * starts as a copy of the text for everyone as it stands. One that is on already (turned on in
 * another tab) stays as it is.
 */
export async function ownWelcomeOn(formData: FormData): Promise<void> {
  const person = await requireInHub()
  await saveTexts(person, formData)
  if (person.welcomeText === null) {
    const shared = await getSharedWelcome(person)
    if (shared === null || !(await setOwnWelcome(person, shared))) {
      return sendBack(person, formData, [NO_LONGER])
    }
  }
  savedWelcome()
}

/**
 * "Use the text for everyone" (Spec 10): after what was typed of the text for everyone is saved,
 * the admin's own version is gone, and theirs is the text for everyone again.
 */
export async function ownWelcomeOff(formData: FormData): Promise<void> {
  const person = await requireInHub()
  await saveTexts(person, formData, false)
  if (!(await setOwnWelcome(person, null))) return sendBack(person, formData, [NO_LONGER])
  savedWelcome()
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
