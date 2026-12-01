// `npm run messaging-use`
//
// How much messaging is used (the vault's project ",implement messaging in the hub", Spec
// 32.5): per week, from its Monday by the hub's day, how many people wrote, how many messages
// they wrote, how many of its emails went out, and the most of them that one person got
// (`weeklyUse` in data/messages.ts; README, Emails and their limits). Numbers alone. It reads the
// database in DATABASE_URL: against production, `DATABASE_URL` is `DATABASE_PUBLIC_URL` of
// `~/.config/pfp-hub/.env` (README, Commands).
import './load-env'
import { weeklyUse } from '@/data/messages'
import { prisma } from '@/data/prisma'

async function main() {
  const weeks = await weeklyUse()
  if (weeks.length === 0) {
    console.log('Nobody has written in messaging yet.')
    return
  }
  console.log('Week of     People who wrote  Messages  Emails sent  Most to one person')
  for (const { week, writers, messages, emails, most } of weeks) {
    console.log(
      `${week}  ${String(writers).padStart(16)}  ${String(messages).padStart(8)}  ${String(emails).padStart(11)}  ${String(most).padStart(18)}`,
    )
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
