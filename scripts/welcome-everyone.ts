// `npm run welcome-everyone -- [--dry-run] [--max <n>] [--only <email>,…]`
//
// Sends the welcome email (Spec 5) to everyone who signed up and has not had it: once, at the
// launch, for those who signed up before `join` welcomed new signups itself (HUB_LIVE); and
// again whenever a welcome failed (the server logs "[join] the welcome email could not be
// sent"). Never twice to one person or inbox, so it can be stopped and run again at any point.
// `--dry-run` only counts. `--max` stops after that many mails. Every run stops at the hub-wide
// cap of welcome mails an hour (WELCOME_CAP_PER_HOUR) and then emails the admins that it is
// reached; while HUB_LIVE, the hub's own hourly catch-up goes on from there.
// `--only` sends to these addresses only, if they are to get it (the test before the launch).
// Uses DATABASE_URL, BETTER_AUTH_URL (the links) and RESEND_API_KEY.
import './load-env'
import { parseArgs } from 'node:util'
import { prisma } from '@/data/prisma'
import { listUnwelcomed } from '@/data/welcome'
import { normalizeEmail } from '@/lib/email-address'
import { welcomeEveryone } from '@/lib/welcome'

async function main() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      max: { type: 'string' },
      only: { type: 'string' },
    },
  })
  const max = values.max === undefined ? Infinity : Number(values.max)
  if (!(max > 0)) throw new Error('--max takes a positive number')
  const named = values.only?.split(',').map((email) => normalizeEmail(email))
  if (named?.some((email) => !email)) throw new Error('--only takes addresses, comma-separated')
  const only = named?.filter((email) => email !== null)

  const all = await listUnwelcomed()
  const emails = only ? all.filter((email) => only.includes(email)) : all
  console.log(`${emails.length} to welcome${only ? ` of the ${only.length} named` : ''}.`)
  if (values['dry-run']) return
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')

  const counts = await welcomeEveryone({ only, max })
  console.log(
    counts,
    `${(await listUnwelcomed()).length} left to welcome.`,
    counts.capped ? 'Stopped at the hourly cap.' : '',
  )
  if (counts.failed > 0) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
