// `npm run delete-person -- <email> [--dry-run]`
//
// Deletes a person on their request (the privacy page promises it; README, Deleting a person):
// the hub's Discord roles of their account, their subscriber at MailerLite (Forget, which
// erases the data; Delete would keep it), and their row in `users` with everything that hangs
// on it. `--dry-run` only says what it would do. It refuses an admin, and a lead until someone
// else leads their groups. Discord and MailerLite go first: if one fails, the row stays, and a
// second run finishes the work. Uses DATABASE_URL, MAILERLITE_API_KEY and the DISCORD_* values.
import './load-env'
import { parseArgs } from 'node:util'
import { deletePersonRow, personToDelete } from '@/data/deletion'
import { prisma } from '@/data/prisma'
import { hubRolesOnDiscord } from '@/lib/discord'
import { normalizeEmail } from '@/lib/email-address'
import { findSubscriber, forgetSubscriber } from '@/lib/newsletter'

const USAGE = 'Usage: npm run delete-person -- <email> [--dry-run]'

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'dry-run': { type: 'boolean', default: false } },
  })
  const email = normalizeEmail(positionals[0] ?? '')
  if (!email || positionals.length !== 1) throw new Error(USAGE)
  const dryRun = values['dry-run']

  const person = await personToDelete(email)
  if (person?.isAdmin) {
    throw new Error(
      `Refused: ${email} is an admin. Take the admin flag away first (README, Deleting a person).`,
    )
  }
  if (person && person.leads.length > 0) {
    throw new Error(
      `Refused: ${email} leads ${person.leads.join(', ')}. Name another lead in Manage first.`,
    )
  }
  const subscriber = await findSubscriber(email)
  const roles = person?.discordUserId ? await hubRolesOnDiscord(person.id, { remove: false }) : null

  console.log(`${dryRun ? 'Would delete' : 'Deleting'} ${email}:`)
  if (person) {
    const { memberships, stepProgress, sessions, signInLinks, feedback } = person.rows
    console.log(
      `  hub: the person, ${memberships} applications and memberships, ${stepProgress} steps done, ` +
        `${feedback} feedback, ${sessions} sessions, ${signInLinks} sign-in links`,
    )
  } else {
    console.log('  hub: nobody with this address')
  }
  console.log(
    subscriber
      ? `  MailerLite: Forget the subscriber (${subscriber.status}; groups: ${subscriber.groups.join(', ') || 'none'})`
      : '  MailerLite: no subscriber with this address',
  )
  console.log(
    roles
      ? `  Discord: take away ${roles.length} of the hub's roles (${roles.join(', ') || 'none held'}); they stay on the server`
      : person?.discordUserId
        ? '  Discord: connected, but not on the server'
        : '  Discord: never connected',
  )
  if (dryRun) return
  if (!person && !subscriber) return

  if (person && roles) await hubRolesOnDiscord(person.id, { remove: true })
  if (subscriber) await forgetSubscriber(subscriber.id)
  if (person) await deletePersonRow(person.id)

  // The record of the deletion, without the address or the name.
  console.log(
    `[delete-person] ${new Date().toISOString()} deleted: ` +
      [
        person ? `hub user ${person.id}` : 'nobody in the hub',
        subscriber ? `MailerLite subscriber ${subscriber.id} forgotten` : 'not in MailerLite',
        roles ? `${roles.length} Discord roles taken away` : 'no Discord roles',
      ].join('; '),
  )
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
