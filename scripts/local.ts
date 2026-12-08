// `npm run local`: the seeded hub on this machine, in one command (the project ",create hub
// v2", Spec 22). It starts the local Postgres (docker compose), brings it to the latest
// migration, fills it with the invented world (scripts/seeding.ts), prints a sign-in link for
// each of the people to look at it as, and starts the hub. `-- --keep` leaves the database
// as it is, so that what was changed by hand stays, and only prints fresh links. Any page
// opens signed in as the seed's admin, in any browser (lib/local-sign-in.ts):
// `LOCAL_SIGN_IN_AS=<name>@seed.example` signs in as somebody else, `off` leaves it signed out.
//
// `-- --built` starts the hub as production builds it (`next build`, `next start`) in place of
// the dev server, whose memory grows by gigabytes as pages are opened (README, Run it locally,
// 7): what the walkthrough and whoever only looks run. It does not follow the source, and it
// signs nobody in by itself, which is the dev server's alone: one of the links does.
//
// Nothing here reaches beyond this machine: without `RESEND_API_KEY` every email is printed
// to this terminal instead of being sent, and without the `DISCORD_*` values Discord is off.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync } from 'node:fs'

// A first run: the settings of the local stack. What stands in the environment wins.
if (!existsSync('.env')) copyFileSync('.env.example', '.env')
process.loadEnvFile('.env')

const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { stdio: 'inherit' })

async function main() {
  const keep = process.argv.includes('--keep')
  const built = process.argv.includes('--built')
  const url = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000')
  if (built) {
    // What the dev server has for not being production, a built hub has by its settings.
    process.env.MESSAGING ??= 'everyone'
    process.env.PROJECT_DIGEST ??= 'everyone'
    process.env.LUMA_CALENDAR_ICS ??= 'fixture'
  }

  run('docker', 'compose', 'up', '-d', '--wait', 'db')
  run('npx', 'prisma', 'migrate', 'deploy')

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
  // Next itself, not through `npx`: a signal to it reaches the server, where `npx` and its shell
  // would keep it for themselves.
  const next = 'node_modules/next/dist/bin/next'
  if (built) run(process.execPath, next, 'build')
  else process.env.LOCAL_SIGN_IN_AS ??= emailOf('renee')
  const as = built ? 'off' : process.env.LOCAL_SIGN_IN_AS

  console.log(`\nHub v2 at ${url.origin}, with invented people.`)
  console.log(!as || as === 'off' ? 'Sign in as:\n' : `Any page opens signed in as ${as}. Or as:\n`)
  console.log(links.join('\n'))
  console.log(
    'Each link signs in once, in the browser that opens it: one private window per person\n' +
      'shows several side by side. A fresh link: npm run sign-in-link -- <name>@seed.example\n',
  )
  // The one process ID to stop the stack by (README, Run it locally, 8): a session that looks
  // for it by name finds the shell that started `npm run local` too, whose end stops nothing.
  console.log(`Stop it: kill ${process.pid}\n`)

  // At the address of `BETTER_AUTH_URL` alone, not on the network too: whoever opens a page is
  // signed in at once.
  const args = [next, built ? 'start' : 'dev', '-H', url.hostname, '-p', url.port || '3000']
  const hub = spawn(process.execPath, args, { stdio: 'inherit' })
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => hub.kill(signal))
  hub.on('exit', (code) => process.exit(code ?? 0))
  stopWithNpm(() => hub.kill('SIGTERM'))
}

/**
 * `npm run local`, killed by its process ID, would leave the hub running: `npm` hands the signal
 * to the shell it runs the script in, and that shell to nobody. So the hub stops once that
 * shell is gone: it is the parent of `tsx`, which is the parent of this script. Only under
 * `npm`, and where there is a `ps` to ask.
 */
function stopWithNpm(stop: () => void) {
  if (process.env.npm_lifecycle_event !== 'local') return
  let shell: number
  try {
    shell = Number(
      execFileSync('ps', ['-o', 'ppid=', '-p', String(process.ppid)], { encoding: 'utf8' }),
    )
  } catch {
    return
  }
  if (!(shell > 1)) return
  const watch = setInterval(() => {
    try {
      process.kill(shell, 0)
    } catch {
      clearInterval(watch)
      stop()
    }
  }, 2000)
  watch.unref()
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
