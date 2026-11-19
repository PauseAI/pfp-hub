import { ActionButton, EmailLayout, Paragraph } from './layout'

// The emails about what waits for the core team (the project ",create hub v2", Spec 7, 9, 14.3,
// 15, 19): to the admins when an application to the hub, a request to become a member, a
// request to list a project or a community's application to become a local group comes in,
// and to whoever sent it when it is decided. Their texts are placeholders for the core team to
// approve (Spec 20). Those to the admins name nobody and quote nothing: they read it in the
// hub. Those about a project or a team name it: its creator typed that name.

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
    subject: 'New application to become a local group',
    text: 'A local community has applied to become a local group.',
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

/**
 * To the applicant, accepted (P 13): the hub is open to them, as a trial member. `url` signs
 * in, as the welcome email's link does; `name` is `greetingNameOf` of their name, or null.
 */
export function HubAcceptedEmail({ url, name }: { url: string; name: string | null }) {
  return (
    <EmailLayout preview="You’re in.">
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      <Paragraph>
        You’re in! You start as a trial member, and after your first month we’ll ask whether you
        want to renew your commitment and become a permanent member.
      </Paragraph>
      <ActionButton href={url}>Open the volunteer hub</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const hubRejectedSubject = 'Your application to the volunteer hub'

/** To the applicant, rejected: they may apply again (Spec 7). `url` is the application. */
export function HubRejectedEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="About your application to the volunteer hub.">
      <Paragraph>
        Thank you for applying to our volunteer hub. We can’t take your application further this
        time.
      </Paragraph>
      <Paragraph>You’re welcome to apply again later.</Paragraph>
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
        Thank you for asking to become a permanent member. We’re not saying yes yet: you stay a
        trial member, and nothing changes in what you can do in the hub.
      </Paragraph>
      <Paragraph>You can send the request again from the hub.</Paragraph>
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
        You asked us to list {group} for everyone. We’re not listing it for now. The project stays
        as it is: whoever has its link can open it and join.
      </Paragraph>
      <Paragraph>You can send the request again from the project’s page.</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const localGroupSubject = (team: string) => `${team} is a local group now`

/**
 * To whoever sent a community's application, and to the lead it named: it was accepted (Spec
 * 15). `lead` is the lead's name, as the hub shows it on the group's page.
 */
export function LocalGroupEmail({ group, url, lead }: Of & { lead: string }) {
  return (
    <EmailLayout preview={`${group} is a local group now.`}>
      <Paragraph>
        {group} applied to become a local group, and it is one now. {lead} leads it. People who want
        to join apply from here on, and its lead accepts them.
      </Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const noLocalGroupSubject = (team: string) => `${team}’s application to become a local group`

/** To whoever sent a community's application: declined; it stays a community, and may apply again. */
export function NoLocalGroupEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`About ${group}’s application to become a local group.`}>
      <Paragraph>
        {group} applied to become a local group. We’re not making it one yet: it stays a local
        community, and nothing changes for its members.
      </Paragraph>
      <Paragraph>You can apply again from the community’s page.</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}
