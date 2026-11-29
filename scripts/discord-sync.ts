// `npm run discord-sync`
//
// Brings Discord up to the hub (the project ",create hub v2", Spec 17): gives every team and
// every project that is listed for everyone the Discord role and channel it lacks, and
// everyone who connected Discord the Discord roles of what they are in, and of the hub's
// Discord roles no others. For when Discord failed an action (the server logs "[discord] …").
// Safe to repeat; it never touches a Discord role the hub did not make. Uses DATABASE_URL and
// the four DISCORD_* variables.
import './load-env'
import { prisma } from '@/data/prisma'
import { discordOn, syncEverything } from '@/lib/discord'

async function main() {
  if (!discordOn()) throw new Error('A DISCORD_* variable is not set')
  const { groups, people, failed } = await syncEverything()
  console.log(
    `${groups} teams and listed projects, ${people} people on Discord, ${failed.length} failed`,
  )
  if (failed.length > 0) process.exitCode = 1
}

main().finally(() => prisma.$disconnect())
