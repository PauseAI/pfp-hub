// `npm run local`: the seeded hub on this machine, in one command (the project ",create hub
// v2", Spec 22). It starts the local Postgres (docker compose), brings it to the latest
// migration, fills it with the invented world (scripts/seeding.ts), prints a sign-in link for
// each of the people to look at it as, and starts the hub. `-- --keep` leaves the database
// as it is, so that what was changed by hand stays, and only prints fresh links. Any page
// opens signed in as the seed's admin, in any browser (lib/local-sign-in.ts):
// `LOCAL_SIGN_IN_AS=<name>@seed.example` signs in as somebody else, `off` leaves it signed out.
//
// PROTOTYPE: `-- --world today` or `-- --world future` starts the hub on one of the map's two
// invented worlds instead (scripts/map-worlds.ts), each in a database of its own beside the
// seed's, which it leaves alone: switching worlds is stopping this and starting the other.
//
// Nothing here reaches beyond this machine: without `RESEND_API_KEY` every email is printed
// to this terminal instead of being sent, and without the `DISCORD_*` values Discord is off.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'
import type { WorldName } from './map-worlds'

// A first run: the settings of the local stack. What stands in the environment wins.
if (!existsSync('.env')) copyFileSync('.env.example', '.env')
process.loadEnvFile('.env')

// PROTOTYPE: the worlds of scripts/map-worlds.ts, which is imported only once the database's
// address is in the environment.
const WORLD_NAMES: readonly WorldName[] = ['today', 'future']

const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { stdio: 'inherit' })

/**
 * PROTOTYPE: the world that `--world` names, and its own database, made if there is none, which
 * everything below then works on.
 */
async function worldAsked(): Promise<WorldName | null> {
  const at = process.argv.indexOf('--world')
  if (at < 0) return null
  const name = WORLD_NAMES.find((world) => world === process.argv[at + 1])
  if (!name) throw new Error(`--world takes one of: ${WORLD_NAMES.join(', ')}`)
  const address = new URL(process.env.DATABASE_URL ?? '')
  const database = `${address.pathname.slice(1)}_${name}`
  const { PrismaClient } = await import('@/generated/prisma/client')
  const server = new PrismaClient({ datasourceUrl: address.href })
  const there = await server.$queryRaw<unknown[]>`
    SELECT 1 FROM pg_database WHERE datname = ${database}`
  if (there.length === 0) await server.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  await server.$disconnect()
  address.pathname = `/${database}`
  process.env.DATABASE_URL = address.href
  return name
}

async function main() {
  const keep = process.argv.includes('--keep')
  const url = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000')

  run('docker', 'compose', 'up', '-d', '--wait', 'db')
  const world = await worldAsked()
  run('npx', 'prisma', 'migrate', 'deploy')
  if (world) return startWorld(world, keep, url)

  // Imported here: the database's address has to be in the environment first.
  const { prisma } = await import('@/data/prisma')
  const { createSignInUrl, LINK_LIFETIME } = await import('@/lib/sign-in')
  const { CAST, emailOf, seed } = await import('./seeding')
  const { PEOPLE } = await import('./world')

  if (!keep) await seed()
  const links: string[] = []
  for (const [state, key, shows] of CAST) {
    const person = await prisma.user.findUnique({ where: { email: emailOf(key) } })
    if (!person) throw new Error(`${emailOf(key)} is not in the database: run without --keep.`)
    const link = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
    links.push(`${state.padEnd(16)} ${PEOPLE[key].name}: ${shows}\n  ${link}\n`)
  }
  await prisma.$disconnect()
  process.env.LOCAL_SIGN_IN_AS ??= emailOf('renee')
  const as = process.env.LOCAL_SIGN_IN_AS

  console.log(`\nHub v2 at ${url.origin}, with invented people.`)
  console.log(!as || as === 'off' ? 'Sign in as:\n' : `Any page opens signed in as ${as}. Or as:\n`)
  console.log(links.join('\n'))
  console.log(
    'Each link signs in once, in the browser that opens it: one private window per person\n' +
      'shows several side by side. A fresh link: npm run sign-in-link -- <name>@seed.example\n',
  )

  startHub(url)
}

/**
 * At the address of `BETTER_AUTH_URL` alone, not on the network too: whoever opens a page is
 * signed in at once.
 */
function startHub(url: URL) {
  const args = ['next', 'dev', '-H', url.hostname, '-p', url.port || '3000']
  const hub = spawn('npx', args, { stdio: 'inherit' })
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => hub.kill(signal))
  hub.on('exit', (code) => process.exit(code ?? 0))
}

/**
 * PROTOTYPE: the hub on one of the map's worlds: fills its database (not with `--keep`), says
 * whom to look as and how, and starts the hub with that world's events.
 */
async function startWorld(name: WorldName, keep: boolean, url: URL) {
  const { prisma } = await import('@/data/prisma')
  const { createSignInUrl, LINK_LIFETIME } = await import('@/lib/sign-in')
  const { calendarFile, seedWorld, worldNamed } = await import('./map-worlds')
  const world = keep ? worldNamed(name) : await seedWorld(name)
  const hub = world.people.filter(({ standing }) => standing === 'trial' || standing === 'member')
  const links: string[] = []
  for (const [email, shows] of world.cast) {
    const person = await prisma.user.findUnique({ where: { email } })
    if (!person) throw new Error(`${email} is not in the database: run without --keep.`)
    const link = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
    links.push(`${person.name} <${email}>: ${shows}\n  ${link}\n`)
  }
  await prisma.$disconnect()
  process.env.LOCAL_SIGN_IN_AS ??= world.cast[0][0]
  if (world.calendar) process.env.LUMA_FIXTURE = calendarFile(name)

  console.log(
    `\nThe map's world "${name}" at ${url.origin}/map: ${world.people.length} invented people, ` +
      `${hub.length} of them in the hub, ${world.groups.length} teams.`,
  )
  console.log(`Any page opens signed in as ${process.env.LOCAL_SIGN_IN_AS}. To look as:\n`)
  console.log(links.join('\n'))
  console.log(
    'Each link signs in once, in the browser that opens it (a private window per person), or\n' +
      `start with one of them: LOCAL_SIGN_IN_AS=<address> npm run local -- --world ${name}\n` +
      `The other world: stop this, then npm run local -- --world ${name === 'today' ? 'future' : 'today'}\n`,
  )
  startHub(url)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
