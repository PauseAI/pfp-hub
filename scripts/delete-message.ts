// `npm run delete-message -- <message id> [--dry-run]`
//
// Takes a message out of Messages (README, Messaging, 13): one of a channel or of a DM, whoever
// wrote it, on a report or because its writer asked us (the privacy page offers it for a channel
// they left), as its writer's own Delete takes it (`takeOutMessage` in data/messages.ts). No page
// lets anybody delete somebody else's message. Its id is the `data-id` of the message on its
// page. `--dry-run` only says what it would take out. It says where the message stood, whose it
// was and when it was written, never its words (CLAUDE.md, Layout, 9). Uses DATABASE_URL: against
// production, `DATABASE_PUBLIC_URL` of `~/.config/pfp-hub/.env` (README, Commands).
import './load-env'
import { parseArgs } from 'node:util'
import { takeOutMessage } from '@/data/messages'
import { prisma } from '@/data/prisma'
import { isId } from '@/lib/messages'

const USAGE = 'Usage: npm run delete-message -- <message id> [--dry-run]'

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'dry-run': { type: 'boolean', default: false } },
  })
  const id = (positionals[0] ?? '').toLowerCase()
  if (positionals.length !== 1 || !isId(id)) throw new Error(USAGE)
  const dryRun = values['dry-run']
  const taken = await takeOutMessage(id, dryRun)
  if (!taken) {
    console.log(`No message ${id}: none with that id, the hub's own line, or deleted already.`)
    return
  }
  const where = taken.channel === null ? 'a direct message' : `the channel of ${taken.channel}`
  const whose = taken.author
    ? `${taken.author.name} <${taken.author.email}>`
    : 'an account deleted since'
  console.log(
    `${dryRun ? 'Would take out' : 'Took out'} the message of ${whose} ` +
      `in ${where}, written ${taken.at.toISOString()}` +
      (taken.answered ? ': it has replies, and leaves "Message deleted" with them.' : '.'),
  )
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
