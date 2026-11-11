// `npm run welcome-everyone -- [--dry-run] [--max <n>] [--only <email>,…]`
//
// Sends the welcome email (Spec 5) to everyone who signed up and has not had it: once, at the
// launch, for those who signed up before `join` welcomed new signups itself (HUB_LIVE); and
// again whenever a welcome failed (the server logs "[join] the welcome email could not be
// sent"). Never twice to one person or inbox, so it can be stopped and run again at any point.
// `--dry-run` only counts. `--max` stops after that many mails (Resend's Free plan: 100 a day).
// `--only` sends to these addresses only, if they are to get it (the test before the launch).
// Uses DATABASE_URL, BETTER_AUTH_URL (the links) and RESEND_API_KEY.
import './load-env'
import { parseArgs } from 'node:util'
import { prisma } from '@/data/prisma'
import { listUnwelcomed } from '@/data/welcome'
import { normalizeEmail } from '@/lib/email-address'
import { sendWelcome } from '@/lib/welcome'

// Resend allowed 10 requests a second per team (measured 2026-11-11), sign-in mails included:
// this leaves almost all of it to them.
const PAUSE_MS = 1200
// This many failures in a row stop the run: something is wrong beyond one address.
const MAX_FAILURES_IN_A_ROW = 5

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
  const only = values.only?.split(',').map((email) => normalizeEmail(email))
  if (only?.some((email) => !email)) throw new Error('--only takes addresses, comma-separated')

  const all = await listUnwelcomed()
  const emails = only ? all.filter((email) => only.includes(email)) : all
  console.log(`${emails.length} to welcome${only ? ` of the ${only.length} named` : ''}.`)
  if (values['dry-run']) return
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')

  const counts = { sent: 0, skipped: 0, failed: 0 }
  let failuresInARow = 0
  for (const email of emails) {
    if (counts.sent >= max) break
    try {
      counts[await sendWelcome(email)]++
      failuresInARow = 0
    } catch (error) {
      counts.failed++
      failuresInARow++
      console.error(`failed: ${email}`, error instanceof Error ? error.message : error)
      if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        console.error(`${MAX_FAILURES_IN_A_ROW} failures in a row: stopped.`)
        break
      }
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }
  console.log(counts, `${(await listUnwelcomed()).length} left to welcome.`)
  if (counts.failed > 0) process.exitCode = 1
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
