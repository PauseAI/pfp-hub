import type { RequestDecision } from '@/data/hub'
import type { Adding } from '@/data/memberships'
import { listReviewerEmails } from '@/data/people'
import type { Person } from '@/data/people'
import type { GroupDecision } from '@/data/requests'
import type { NewGroup } from '@/data/teams'
import {
  AddedEmail,
  addedSubject,
  HubAcceptedEmail,
  hubAcceptedSubject,
  HubRejectedEmail,
  hubRejectedSubject,
  ListedEmail,
  listedSubject,
  LocalGroupEmail,
  localGroupSubject,
  MemberAcceptedEmail,
  memberAcceptedSubject,
  MemberDeclinedEmail,
  memberDeclinedSubject,
  NEW_REQUEST,
  NewLocalGroupEmail,
  newLocalGroupSubject,
  NewRequestEmail,
  NoLocalGroupEmail,
  noLocalGroupSubject,
  NotListedEmail,
  notListedSubject,
} from '@/emails/hub'
import { tellAdmins } from './admin-alarm'
import { sendEmail } from './email'
import { env } from './env'
import { greetingNameOf } from './format'
import { groupPath } from './links'
import { createSignInUrl, LINK_LIFETIME } from './sign-in'

// The emails about what waits for the core team (the project ",create hub v2", Spec 7, 9,
// 14.3, 15, 19): what follows an application to the hub, a request to become a member, a
// request to list a project and a community's application to become a local group, and a
// decision on any of them; to every admin, a new local group; and to whoever an admin adds to
// a team, that they are in it (since 2026-11-29). The actions send them after the response
// (`after()`): an email that fails is logged and changes nothing that was saved.

/** Emails to the admins about one kind of request, hub-wide, in a day: a flood is read in the hub. */
const REQUEST_MAILS_PER_DAY = 50

/**
 * Tells whoever reviews for the core team that something came in that waits for the admins
 * (Spec 19): each new one, up to `REQUEST_MAILS_PER_DAY` a day of each kind. That is the
 * admins marked `reviewer`, and every admin while none is (`listReviewerEmails`); every admin
 * finds it in their list either way.
 */
export async function tellAdminsOfRequest(kind: keyof typeof NEW_REQUEST): Promise<void> {
  await tellAdmins(
    `request-${kind}`,
    NEW_REQUEST[kind].subject,
    async () => NewRequestEmail({ kind, url: `${env.BETTER_AUTH_URL}/applications` }),
    '[hub] the admins could not be told of a request',
    { limit: REQUEST_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
    listReviewerEmails,
  )
}

/**
 * Tells every admin that someone created a local group (Spec 19): every admin, and not the
 * reviewers alone, since a new group is rare; up to `REQUEST_MAILS_PER_DAY` a day. Nothing
 * waits to be decided, so it stands in no list.
 */
export async function tellAdminsOfNewGroup(creator: Person, group: NewGroup): Promise<void> {
  await tellAdmins(
    'new-local-group',
    newLocalGroupSubject(group.name),
    async () =>
      NewLocalGroupEmail({
        group: group.name,
        place: group.place,
        creator: greetingNameOf(creator.name),
        url: `${env.BETTER_AUTH_URL}${groupPath(group)}`,
      }),
    '[hub] the admins could not be told of a new local group',
    { limit: REQUEST_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
  )
}

/**
 * Tells whoever an admin added to a team that they are in it (rule 51; since 2026-11-29): who
 * added them, by the first name alone (`greetingNameOf`), the way to the team's page, and that
 * they leave it there. Nobody else hears of it.
 */
export async function tellOfAdding({ email, group }: Adding, admin: Person): Promise<void> {
  const by = greetingNameOf(admin.name)
  try {
    await sendEmail({
      to: email,
      subject: addedSubject(group.name, by),
      body: AddedEmail({ group: group.name, url: `${env.BETTER_AUTH_URL}${groupPath(group)}`, by }),
    })
  } catch (error) {
    console.error('[hub] the email to whoever was added to a team could not be sent', error)
  }
}

/**
 * Tells the person what was decided (Spec 7, 9): accepted into the hub, with a link that
 * signs them in as the welcome email's does; rejected, that they may apply again; and the
 * answer to their request to become a member.
 */
export async function tellOfDecision({ kind, status, person }: RequestDecision): Promise<void> {
  const hub = env.BETTER_AUTH_URL
  try {
    if (kind === 'hub' && status === 'accepted') {
      const url = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
      const body = HubAcceptedEmail({ url, name: greetingNameOf(person.name) })
      await sendEmail({ to: person.email, subject: hubAcceptedSubject, body })
    } else if (kind === 'hub') {
      const body = HubRejectedEmail({ url: `${hub}/apply` })
      await sendEmail({ to: person.email, subject: hubRejectedSubject, body })
    } else if (status === 'accepted') {
      const body = MemberAcceptedEmail({ url: hub })
      await sendEmail({ to: person.email, subject: memberAcceptedSubject, body })
    } else {
      const body = MemberDeclinedEmail({ url: hub })
      await sendEmail({ to: person.email, subject: memberDeclinedSubject, body })
    }
  } catch (error) {
    console.error(`[hub] the email about a ${kind} request could not be sent`, error)
  }
}

/**
 * Tells whoever sent a request to list a project, or a community's application to become a
 * local group, what was decided (Spec 19); a community that became a local group also its
 * lead, where somebody else sent it.
 */
export async function tellOfGroupDecision(decision: GroupDecision): Promise<void> {
  const { kind, status, group, sender, lead } = decision
  const of = { group: group.name, url: `${env.BETTER_AUTH_URL}${groupPath(group)}` }
  const to = [sender?.email, lead?.email].filter((email) => email !== undefined)
  const email =
    kind === 'listing'
      ? status === 'accepted'
        ? { subject: listedSubject(group.name), body: ListedEmail(of) }
        : { subject: notListedSubject(group.name), body: NotListedEmail(of) }
      : status === 'accepted' && lead
        ? {
            subject: localGroupSubject(group.name),
            body: LocalGroupEmail({ ...of, lead: lead.name }),
          }
        : { subject: noLocalGroupSubject(group.name), body: NoLocalGroupEmail(of) }
  for (const address of new Set(to)) {
    try {
      await sendEmail({ to: address, ...email })
    } catch (error) {
      console.error(`[hub] the email about a ${kind} request could not be sent`, error)
    }
  }
}
