import { discordOn, hubRolesOnDiscord } from './discord'
import { env } from './env'
import { findSubscriber, forgetSubscriber } from './newsletter'

// What deleting a person reaches beyond the hub's database (README, Deleting a person): the
// hub's Discord roles on their Discord account, taken away (they stay on the server), and for
// `npm run delete-person` their subscriber at MailerLite, forgotten; whoever deletes their own
// account stays on the newsletter, which has its own way out (the project ",create hub v2",
// Spec 6). Both go before the person's row (data/deletion.ts): if one fails, the row stays,
// and trying again finishes the work. Used by the person's own "Delete account" (app/me/delete)
// and by `npm run delete-person`.

type Deletable = { id: string; discordUserId: string | null }

/**
 * What there is of the person outside the hub: their subscriber at MailerLite (asked only
 * where `newsletter`, the command's deletion: one's own leaves it), and the names of the hub's
 * Discord roles they hold (null: not connected, or not on the server). A service that is
 * not set up (MAILERLITE_API_KEY, DISCORD_*) is left out, as on the local stack. Throws if one
 * cannot be asked.
 */
export async function tracesOf(
  person: Deletable | null,
  email: string,
  { newsletter }: { newsletter: boolean },
) {
  const subscriber = newsletter && env.MAILERLITE_API_KEY ? await findSubscriber(email) : null
  const roles =
    person?.discordUserId && discordOn()
      ? await hubRolesOnDiscord(person.id, { remove: false })
      : null
  return { subscriber, roles, newsletter }
}

export type Traces = Awaited<ReturnType<typeof tracesOf>>

/** Takes the Discord roles away, forgets the subscriber. Throws if Discord or MailerLite fails. */
export async function eraseTraces(person: Deletable | null, { subscriber, roles }: Traces) {
  if (person && roles) await hubRolesOnDiscord(person.id, { remove: true })
  if (subscriber) await forgetSubscriber(subscriber.id)
}

/** The record of a deletion, for the log: ids only, no address or name. */
export function deletionRecord(tag: string, personId: string | null, traces: Traces): string {
  return (
    `[${tag}] ${new Date().toISOString()} deleted: ` +
    [
      personId ? `hub user ${personId}` : 'nobody in the hub',
      traces.subscriber
        ? `MailerLite subscriber ${traces.subscriber.id} forgotten`
        : traces.newsletter
          ? 'not in MailerLite'
          : 'MailerLite left as it is',
      traces.roles ? `${traces.roles.length} Discord roles taken away` : 'no Discord roles',
    ].join('; ')
  )
}
