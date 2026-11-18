// `npm run seed`: fills the local stack with the invented world of scripts/world.ts, so that
// every state of every page can be looked at, and lists whom to sign in as
// (`npm run sign-in-link -- <address>`). `npm run local` does both and starts the hub; the
// walkthrough (scripts/walkthrough.py) signs in as each of them in a browser.
import './load-env'
import { prisma } from '@/data/prisma'
import { CAST, emailOf, seed } from './seeding'
import { PEOPLE } from './world'

async function main() {
  await seed()
  // `-- --json`: the cast alone, for scripts/walkthrough.py.
  if (process.argv.includes('--json')) {
    const cast = CAST.map(([state, key]) => ({ state, email: emailOf(key) }))
    console.log(JSON.stringify(cast))
    return
  }
  console.log(`Seeded the invented world: ${Object.keys(PEOPLE).length} people.\n`)
  console.log('Sign in as one of them with `npm run sign-in-link -- <address>`:')
  for (const [state, key, shows] of CAST) {
    console.log(`  ${state.padEnd(16)} ${emailOf(key).padEnd(22)} ${PEOPLE[key].name} ${shows}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
