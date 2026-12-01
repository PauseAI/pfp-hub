// `npm run discord-sync`
//
// Brings the Discord roles up to the hub (the project ",create hub v2", Spec 17): gives everyone
// who connected Discord the Discord roles of what they are in, of what carries one, and of the
// hub's Discord roles no others. It makes no Discord role and no channel (since 2026-12-01).
// For when Discord failed an action (the server logs "[discord] …"). Safe to repeat; it never
// touches a Discord role the hub did not make. Uses DATABASE_URL and the four DISCORD_*
// variables.
import './load-env'
import { prisma } from '@/data/prisma'
import { discordOn, syncEverything } from '@/lib/discord'

async function main() {
  if (!discordOn()) throw new Error('A DISCORD_* variable is not set')
  const { people, failed } = await syncEverything()
  console.log(`${people} people on Discord, ${failed.length} failed`)
  if (failed.length > 0) process.exitCode = 1
}

main().finally(() => prisma.$disconnect())
