// `npm run check-accounts -- make <address> <address> …`
// `npm run check-accounts -- delete <address> <address> …`
//
// The accounts a check on production makes for itself, and deletes when it is done (README,
// Messaging, "A check on production"; scripts/checking.ts): each on an address of a mailbox
// of ours that no account of the hub has, marked TEST, in the hub and no admin, with a project
// of their own. `make` prints a sign-in link for each (valid 14 days, once; a fresh one:
// `npm run sign-in-link -- <address>`). It talks to the database in DATABASE_URL and builds
// its links from BETTER_AUTH_URL; `delete` also asks MailerLite and Discord, with
// MAILERLITE_API_KEY and the DISCORD_* values, where they are set.
import './load-env'
import { prisma } from '@/data/prisma'
import { deleteAccounts, makeAccounts } from './checking'

const USAGE = 'Usage: npm run check-accounts -- make|delete <address> <address> …'

async function main() {
  const [act, ...addresses] = process.argv.slice(2)
  if (act === 'make') {
    const { people, project, channel } = await makeAccounts(addresses)
    console.log('Made, for a check:')
    for (const { name, email, link, dm } of people) {
      console.log(`  ${name}, ${email}\n    ${link}\n    a DM with them: ${dm}`)
    }
    console.log(`  their project: ${project}\n  its channel:   ${channel}`)
    const named = people.map(({ email }) => email).join(',')
    console.log(`While MESSAGING is some, MESSAGING_FOR has to name them:\n  ${named}`)
  } else if (act === 'delete') {
    for (const line of await deleteAccounts(addresses)) console.log(line)
  } else {
    throw new Error(USAGE)
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
