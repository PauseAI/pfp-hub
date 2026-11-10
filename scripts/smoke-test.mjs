// `npm run smoke`: builds the Docker image as Railway does and proves it against a throwaway
// Postgres in Docker. The container has to migrate and start; then the health check, a signup
// and a whole sign-in are run against it over HTTP. Needs Docker and Node, nothing installed.
// Every item ends with this passing on `main` (CLAUDE.md, rule 7).
import { execFileSync, spawnSync } from 'node:child_process'

const run = `pfp-hub-smoke-${process.pid}`
const image = 'pfp-hub:smoke'
const db = `${run}-db`
const app = `${run}-app`

const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
/** Everything the app container has written, to either stream. */
function appLog() {
  const { stdout, stderr } = spawnSync('docker', ['logs', app], { encoding: 'utf8' })
  return `${stdout}${stderr}`
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let passed = 0
function check(what, ok, detail = '') {
  if (!ok) throw new Error(`FAILED: ${what}${detail ? `\n${detail}` : ''}`)
  passed += 1
  console.log(`  ok  ${what}`)
}

async function until(what, attempt, seconds) {
  for (let waited = 0; waited < seconds; waited++) {
    try {
      if (await attempt()) return
    } catch {
      // Not yet.
    }
    await sleep(1000)
  }
  throw new Error(`FAILED: ${what} within ${seconds} seconds`)
}

/** The hidden fields and inputs of the page's form: what a browser would post. */
function formOf(html) {
  const form = new FormData()
  for (const [input] of html.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(input)?.[1]
    if (name) form.set(name, /value="([^"]*)"/.exec(input)?.[1] ?? '')
  }
  return form
}

async function main() {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  console.log(`Building ${image} from ${commit.slice(0, 7)}`)
  execFileSync(
    'docker',
    ['build', '--quiet', '-t', image, '--build-arg', `RAILWAY_GIT_COMMIT_SHA=${commit}`, '.'],
    { stdio: 'inherit' },
  )

  docker('network', 'create', run)
  docker(
    ...['run', '-d', '--name', db, '--network', run, '--tmpfs', '/var/lib/postgresql'],
    ...['-e', 'POSTGRES_PASSWORD=postgres', '-e', 'POSTGRES_DB=pfp_hub', 'postgres:18'],
  )
  // The TCP check: the image's first start also listens on its socket, before it restarts.
  await until('Postgres is up', () => docker('exec', db, 'pg_isready', '-h', '127.0.0.1'), 60)

  docker(
    ...['run', '-d', '--name', app, '--network', run, '-p', '127.0.0.1::3000'],
    ...['-e', `DATABASE_URL=postgresql://postgres:postgres@${db}:5432/pfp_hub`],
    ...['-e', 'BETTER_AUTH_URL=http://localhost:3000'],
    ...['-e', 'BETTER_AUTH_SECRET=only-for-the-smoke-test'],
    ...['-e', `RAILWAY_GIT_COMMIT_SHA=${commit}`, image],
  )
  const base = `http://${docker('port', app, '3000')}`
  const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' })
  const post = (path, body, headers = {}) =>
    fetch(base + path, {
      method: 'POST',
      body,
      headers: { origin: base, ...headers },
      redirect: 'manual',
    })
  const sql = (query) =>
    docker('exec', db, 'psql', '-U', 'postgres', '-d', 'pfp_hub', '-Atc', query)

  console.log('The container migrates and starts')
  await until('the health check answers', async () => (await get('/api/health')).ok, 90)
  const health = await (await get('/api/health')).json()
  check(
    '/api/health reports the commit it was built from',
    health.ok && health.commit === commit,
    JSON.stringify(health),
  )
  check(
    'the migrations ran',
    Number(sql('select count(*) from _prisma_migrations where finished_at is not null')) >= 1,
  )

  console.log('A signup lands')
  const signup = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Smoke Test',
    email: 'Smoke@Example.com',
    zip: '52240',
    src: 'smoke',
  })) {
    signup.set(name, value)
  }
  const joined = await post('/api/join', signup)
  check(
    'POST /api/join answers {"ok":true}',
    joined.status === 200 && (await joined.json()).ok === true,
  )
  check(
    'the person is in the database, with the state of their ZIP',
    sql("select name, zip, state, source from users where email = 'smoke@example.com'") ===
      'Smoke Test|52240|IA|smoke',
  )
  const noScript = await post('/api/join', new URLSearchParams(signup), { accept: 'text/html' })
  check(
    'a form posted without JavaScript is sent on to the confirmation',
    noScript.status === 303 &&
      noScript.headers.get('location') === 'https://peopleforapause.org/join#joined',
  )
  check('sending it again adds nobody', sql('select count(*) from users') === '1')
  const badZip = await post(
    '/api/join',
    new URLSearchParams({ name: 'x', email: 'x@example.com', zip: 'abc' }),
  )
  check(
    'a wrong ZIP is refused',
    badZip.status === 400 && (await badZip.json()).error === 'invalid zip',
  )
  check('GET /api/join is not allowed', (await get('/api/join')).status === 405)

  console.log('Signing in')
  const signedOut = await get('/')
  check(
    'the hub sends a signed-out visitor to /sign-in',
    signedOut.status === 307 && signedOut.headers.get('location') === '/sign-in',
  )
  const signInPage = await get('/sign-in')
  const signInHtml = await signInPage.text()
  check(
    'the sign-in page is served',
    signInPage.status === 200 && signInHtml.includes('Email me a sign-in link'),
  )

  const printed = docker('exec', app, 'npm', 'run', '-s', 'sign-in-link', '--', 'smoke@example.com')
  const link = '/sign-in/link?token=' + new URL(printed).searchParams.get('token')
  check(
    'the script prints a sign-in link',
    /^http:\/\/localhost:3000\/sign-in\/link\?token=[\w-]{43}$/.test(printed),
    printed,
  )

  const landing = await (await get(link)).text()
  check(
    'the landing page offers the button',
    landing.includes('smoke@example.com') && landing.includes('$ACTION_ID_'),
  )
  check(
    'opening the link has not used it',
    (await (await get(link)).text()).includes('$ACTION_ID_'),
  )

  const foreign = await post(link, formOf(landing), { origin: 'https://evil.example' })
  check(
    'a post from another site is refused',
    foreign.status >= 400 && foreign.headers.getSetCookie().length === 0,
  )

  const redeemed = await post(link, formOf(landing))
  const cookie = redeemed.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  const attributes = redeemed.headers.getSetCookie().join().toLowerCase()
  check(
    'the button signs in and goes to the hub',
    redeemed.status === 303 && redeemed.headers.get('location') === '/',
  )
  check(
    'the session is an httpOnly cookie for 90 days',
    cookie.includes('session_token=') &&
      attributes.includes('httponly') &&
      attributes.includes('max-age=7776000'),
    attributes,
  )

  const home = await get('/', { cookie })
  const homeHtml = await home.text()
  check('the hub knows who is signed in', home.status === 200 && homeHtml.includes('Smoke Test'))

  sql("update sessions set expires_at = now() + interval '88 days'")
  const later = await get('/', { cookie })
  check(
    'a visit two days later extends the session to 90 days again',
    later.headers.getSetCookie().join().toLowerCase().includes('max-age=7776000') &&
      sql("select expires_at > now() + interval '89 days' from sessions") === 't',
  )

  const again = await (await get(link)).text()
  check(
    'the link works once: used, it offers a fresh one to its address',
    again.includes('already been used') && again.includes('value="smoke@example.com"'),
  )
  const reused = await post(link, formOf(landing))
  check(
    'posting it again signs nobody in',
    reused.headers.getSetCookie().length === 0 && reused.headers.get('location') !== '/',
  )

  const request = formOf(signInHtml)
  request.set('email', 'smoke@example.com')
  const asked = await post('/sign-in', request)
  check(
    'asking for a link is answered "sent"',
    asked.status === 303 && asked.headers.get('location') === '/sign-in?sent=1',
  )
  await until(
    'the email is handed to the transport',
    () => appLog().includes('[email] not sent'),
    10,
  )
  check('no sign-in link is written to the log', !appLog().includes('token='))

  const out = await post('/', formOf(homeHtml), { cookie })
  check(
    'signing out goes to /sign-in',
    out.status === 303 && out.headers.get('location') === '/sign-in',
  )
  check('and ends the session', (await get('/', { cookie })).status === 307)

  console.log('A deploy that cannot work')
  const broken = spawnSync(
    'docker',
    [
      ...['run', '--rm', '--network', run],
      ...['-e', `DATABASE_URL=postgresql://postgres:postgres@${db}:5432/pfp_hub`],
      ...['-e', 'BETTER_AUTH_URL=http://localhost:3000', image],
    ],
    { encoding: 'utf8', timeout: 60_000 },
  )
  check(
    'the server stops at start when a variable it needs is missing',
    broken.status === 1 && `${broken.stdout}${broken.stderr}`.includes('BETTER_AUTH_SECRET'),
    `exit ${broken.status}\n${broken.stderr}`,
  )

  console.log(`\nSmoke test passed: ${passed} checks on ${commit.slice(0, 7)}.`)
}

let failed = false
try {
  await main()
} catch (error) {
  failed = true
  console.error(`\n${error.message}`)
  console.error(`\n--- log of the app container ---\n${appLog().split('\n').slice(-60).join('\n')}`)
} finally {
  for (const args of [
    ['rm', '-f', app, db],
    ['network', 'rm', run],
  ]) {
    try {
      execFileSync('docker', args, { stdio: 'ignore' })
    } catch {
      // Already gone.
    }
  }
}
process.exit(failed ? 1 : 0)
