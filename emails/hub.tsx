import { EVENTS_URL } from '@/lib/links'
import { ActionButton, AdminEmail, EmailLayout, Foot, Paragraph } from './layout'

// The emails about what waits for the core team (the project ",create hub v2", Spec 7, 9, 14.3,
// 15, 19): to the admins when an application to the hub, a request to become a member, a
// request to list a project or a forming local group's application to become established
// comes in, and to whoever sent it when it is decided; to every admin when someone creates
// a local group, which waits for nobody; and to whoever an admin adds to a team (since
// 2026-11-29). Their words name both kinds of local team a local group, forming or established
// (Spec 12, 20). Their texts are the core team's to change (Spec 20). Those to the admins name
// nobody and quote nothing: they read it in the hub; the one on a new local group names its
// creator, and the one to whoever was added the admin, by the first name alone
// (`greetingNameOf`; CLAUDE.md, rule 8). Those about a project or a team name it: its creator
// typed that name.

export const NEW_REQUEST = {
  hub: {
    subject: 'New application to the volunteer hub',
    text: 'Someone has applied to join the volunteer hub.',
  },
  member: {
    subject: 'New request to become a permanent member',
    text: 'A trial member has asked to become a permanent member.',
  },
  listing: {
    subject: 'New request to list a project',
    text: 'A volunteer has asked to list their project for everyone.',
  },
  local_group: {
    subject: 'New application to become an established local group',
    text: 'A forming local group has applied to become established.',
  },
}

/** To every admin: an application to the hub, or a request to become a member, came in. */
export function NewRequestEmail({ kind, url }: { kind: keyof typeof NEW_REQUEST; url: string }) {
  return (
    <EmailLayout preview={NEW_REQUEST[kind].text}>
      <Paragraph>{NEW_REQUEST[kind].text}</Paragraph>
      <ActionButton href={url}>Review it</ActionButton>
    </EmailLayout>
  )
}

export const hubAcceptedSubject = 'Your application was accepted'

// The welcome of whoever an admin accepts into the hub (the vault's item `make the hub's
// acceptance email a personal welcome from the admin who accepted`, Spec 1 to 5): the admin's
// text (lib/admin-email.ts), which the page of their Accept loads below the hub's greeting and
// sends as they edited it, and below it what the hub adds, the button and the line on the trial
// month, which that page shows as they stand here (`WelcomeAdds` in
// components/hub-application.tsx).

/** The button below an admin's text, which signs in. */
export const OPEN_THE_HUB = 'Open the volunteer hub'

/** The line below it, on the trial month (Spec 9): the hub's, as the email said it before. */
export const TRIAL_LINE =
  'You start as a trial member, and after your first month the hub will ask whether you want to renew your commitment and become a permanent member.'

/**
 * The standard text of an admin's welcome, theirs until they save their own (Spec 4 and 5
 * there): Matilda's draft with its open slots closed, until Felix or Matilda have written the
 * final one. `name` is `greetingNameOf` of the admin's name, which it says and signs with; null
 * leaves out both.
 */
export function welcomeText(name: string | null): string {
  return [
    `${name ? `I’m ${name}. ` : ''}On behalf of the People for a Pause team, welcome. I’m here to help you and our other volunteers to play to their strengths and build a movement unlike anything the world has seen before, because we both know the occasion calls for it.`,
    'So what now? Please explore our Volunteer Hub. You’ll find resources and projects and teams you can apply to join.',
    `We’re committed to building this movement as fast as possible, so we’re relying on the Hub to give you the interface you need with the community and the projects we’re all working on together, but you can reach out to our team if you need anything, of course. Just reply to this email. Our events are on our calendar: ${EVENTS_URL}`,
    'I look forward to us playing our parts together to ensure humanity stays in control of AI.',
    ...(name ? [name] : []),
  ].join('\n\n')
}

/**
 * To the applicant, accepted (P 13): the text the admin sent from the page of their Accept, as
 * an admin's email has it (`AdminEmail`); then the button, `url`, which signs in as the welcome
 * email's link does, and the line on the trial month.
 */
export function HubAcceptedEmail({ text, url }: { text: string; url: string }) {
  return (
    <AdminEmail text={text}>
      <ActionButton href={url}>{OPEN_THE_HUB}</ActionButton>
      <Paragraph>{TRIAL_LINE}</Paragraph>
    </AdminEmail>
  )
}

export const hubRejectedSubject = 'Your application to the volunteer hub'

/**
 * To the applicant, rejected: they may apply again, with the form filled in with what they
 * sent, which the hub deletes after 30 days (Spec 7; `KEPT_DAYS` in data/hub.ts). `url` is the
 * application. Its first paragraph is that of the rejection from a project or a team
 * (emails/applications.tsx).
 */
export function HubRejectedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="About your application to the volunteer hub.">
      <Paragraph>
        Thank you for applying to our volunteer hub. We can’t take your application further this
        time.
      </Paragraph>
      <Paragraph>
        You’re welcome to apply again later. The form keeps your answers for 30 days, then we delete
        them.
      </Paragraph>
      <ActionButton href={url}>Open the application</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const memberAcceptedSubject = 'You’re a permanent member now'

/** To the trial member whose request was accepted (Spec 9). `url` is the hub. */
export function MemberAcceptedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="Your request was accepted.">
      <Paragraph>
        You asked to become a permanent member of People for a Pause, and you are one now. Thank you
        for your first month with us!
      </Paragraph>
      <ActionButton href={url}>Open the volunteer hub</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const memberDeclinedSubject = 'Your request to become a permanent member'

/** To the trial member whose request was declined: they stay one, and may ask again (Spec 9). */
export function MemberDeclinedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="About your request to become a permanent member.">
      <Paragraph>
        We’ve looked at your request to become a permanent member, and the answer is no for now.
      </Paragraph>
      <Paragraph>
        You stay a trial member, with the hub open to you as before. When you want to, send the
        request again from the box on Projects.
      </Paragraph>
      <ActionButton href={url}>Open the volunteer hub</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

type Of = { group: string; url: string }

export const listedSubject = (project: string) => `${project} is listed for everyone`

/** To the project's creator: the request to list it was accepted (Spec 14.3). `url` is its page. */
export function ListedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`${group} is listed for everyone.`}>
      <Paragraph>
        You asked us to list {group} for everyone. It is listed now: everyone in the volunteer hub
        finds it among the national projects.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const notListedSubject = (project: string) => `Your request to list ${project}`

/** To the project's creator: the request was declined; it stays unlisted, and they may ask again. */
export function NotListedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`About your request to list ${group}.`}>
      <Paragraph>
        We won’t list {group} for everyone for now. Anyone you give its link to can still open it
        and join.
      </Paragraph>
      <Paragraph>You can send the request again from the foot of its page.</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const localGroupSubject = (team: string) => `${team} is an established local group now`

/**
 * To whoever sent a forming group's application, and to the lead it named: it was accepted
 * (Spec 15). `lead` is the lead's name, as the hub shows it on the group's page.
 */
export function LocalGroupEmail({ group, url, lead }: Of & { lead: string }) {
  return (
    <EmailLayout preview={`${group} is an established local group now.`}>
      <Paragraph>
        {group} applied to become an established local group, and it is one now. {lead} leads it.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const noLocalGroupSubject = (team: string) =>
  `${team}’s application to become an established local group`

/** To whoever sent a forming group's application: declined; it stays forming, and may apply again. */
export function NoLocalGroupEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`About ${group}’s application to become an established local group.`}>
      <Paragraph>
        We haven’t made {group} an established local group for now. Nothing changes for its members,
        and any of them can apply again from the group’s page.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const addedSubject = (group: string, by: string | null) =>
  `${by ?? 'We'} added you to ${group}`

/**
 * To whoever an admin added to a team in its Manage (rule 51; since 2026-11-29): who added them,
 * by `greetingNameOf` of the admin's name (null: "We"), the way to the team's page, and that
 * they leave it there.
 */
export function AddedEmail({ group, url, by }: Of & { by: string | null }) {
  const added = `${by ?? 'We'} added you to ${group} in the volunteer hub.`
  return (
    <EmailLayout preview={added}>
      <Paragraph>{added}</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>
        If you’d rather not be in it, there’s “Leave team” at the foot of its page.
      </Paragraph>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const newLocalGroupSubject = (group: string) => `New local group: ${group}`

/**
 * To every admin, when someone creates a local group (Spec 19): its name and town, who created
 * it, by `greetingNameOf` of their name (null: "Someone"), and the way to its page, which
 * shows who is in it. Nothing waits for a decision.
 */
export function NewLocalGroupEmail({
  group,
  place,
  creator,
  url,
}: Of & { place: string | null; creator: string | null }) {
  const created = `${creator ?? 'Someone'} created ${group}, a new local group${place ? ` in ${place}` : ''}.`
  return (
    <EmailLayout preview={created}>
      <Paragraph>{created}</Paragraph>
      <Paragraph>Nobody has to approve it. You can see who is in it on its page.</Paragraph>
      <ActionButton href={url}>Open the group</ActionButton>
    </EmailLayout>
  )
}

export const nearbyGroupSubject = (group: string) => `A local group near you: ${group}`

/**
 * To each member within 50 miles of a local group that an admin made established (rule 64;
 * since 2026-11-30): its name, its town, how far it is from them (from their ZIP code's centre
 * to its town area's, as the map measures it), the way to its page, and at the foot the page
 * that turns these emails off (`settings`, lib/email-links.ts). It names nobody.
 */
export function NearbyGroupEmail({
  group,
  town,
  miles,
  url,
  settings,
}: Of & { town: string; miles: number; settings: string }) {
  const far = Math.max(1, Math.round(miles))
  return (
    <EmailLayout preview={`${group} is now an established local group.`}>
      <Paragraph>
        {group} is now an established local group. It’s in {town}, {far}{' '}
        {far === 1 ? 'mile' : 'miles'} from you.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
      <Foot settings={settings}>
        We email you when a local group is established within 50 miles of you.
      </Foot>
    </EmailLayout>
  )
}
