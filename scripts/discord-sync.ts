// `npm run discord-sync`
//
// Brings Discord up to the hub (Spec 23): gives each stream and local group the role and
// channel it lacks, and everyone who connected Discord the roles of what they are in. For
// when Discord failed an action (the server logs "[discord] …"). Safe to repeat; it never
// touches a role the hub did not make. Uses DATABASE_URL and the four DISCORD_* variables.
import './load-env'
import { everythingOnDiscord } from '@/data/discord'
import { prisma } from '@/data/prisma'
import { discordOn, ensureGroupDiscord, syncRoles } from '@/lib/discord'

async function main() {
  if (!discordOn()) throw new Error('A DISCORD_* variable is not set')
  const { groups, people } = await everythingOnDiscord()
  let failed = 0
  for (const { id, slug } of groups) {
    await ensureGroupDiscord(id).catch((error) => {
      failed++
      console.error(`failed: ${slug}`, error)
    })
  }
  for (const id of people) {
    await syncRoles(id).catch((error) => {
      failed++
      console.error(`failed: person ${id}`, error)
    })
  }
  console.log(`${groups.length} groups, ${people.length} people on Discord, ${failed} failed`)
  if (failed > 0) process.exitCode = 1
}

main().finally(() => prisma.$disconnect())
