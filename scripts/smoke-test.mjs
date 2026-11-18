// `npm run smoke`: builds the Docker image as Railway does and proves it against a throwaway
// Postgres in Docker. The container has to migrate and start; then the health check, a signup,
// a whole sign-in, an admin filling the hub through Manage and a first visit to it (the
// onboarding, a quest that anybody joins, a step marked done, Get started) are run against it
// over HTTP, as a browser without JavaScript would. Needs Docker and Node, nothing installed.
// Every item ends with this passing (CLAUDE.md, rule 7).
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

/** An attribute's value as the browser reads it: React escapes these five. */
const unescape = (value) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

/**
 * The hidden fields and inputs of a page's form: what a browser would post. Of the form with
 * this `data-testid`, where a page has several; without one, of the page's own form, not the
 * feedback button's.
 */
function formOf(html, testId) {
  const form = new FormData()
  if (testId) {
    html = new RegExp(`<form[^>]*data-testid="${testId}"[^]*?</form>`).exec(html)?.[0]
    if (!html) throw new Error(`FAILED: the page has no form "${testId}"`)
  } else {
    html = html.replace(/<form[^>]*data-testid="feedback-form"[^]*?<\/form>/, '')
  }
  for (const [input] of html.matchAll(/<input[^>]*>/g)) {
    const name = /name="([^"]*)"/.exec(input)?.[1]
    if (name) form.set(name, unescape(/value="([^"]*)"/.exec(input)?.[1] ?? ''))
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
    ...['-e', 'CRON_SECRET=only-for-the-smoke-test'],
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
  check(
    'and left one group in an empty hub: the quest that comes with a local community, without steps',
    sql('select kind, enrolls, listed, (select count(*) from steps) from groups') ===
      'quest|communities|f|0',
  )

  console.log('The backup job dumps the database')
  check('the backup refuses a wrong secret', (await post('/api/cron/backup', null)).status === 401)
  const backup = await post('/api/cron/backup', null, {
    authorization: 'Bearer only-for-the-smoke-test',
  })
  const dumped = backup.ok ? await backup.json() : { status: backup.status, log: appLog() }
  check('pg_dump runs in the image', dumped.ok && dumped.dumpKb > 0, JSON.stringify(dumped))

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
  // A caller without Netlify's signature has five requests a day (lib/join.ts), and those were
  // three of them: whatever else is posted to /api/join here has to fit before this.
  await post('/api/join', signup)
  await post('/api/join', signup)
  const sixth = await post('/api/join', signup)
  check(
    'the sixth request of a day from a caller without Netlify is refused',
    sixth.status === 429 && (await sixth.json()).error === 'rate limited',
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
  const policyOf = (response) =>
    response.headers.get('content-security-policy') ??
    response.headers.get('content-security-policy-report-only') ??
    ''
  const nonceOf = (policy) =>
    /script-src 'self' 'nonce-([^']+)' 'strict-dynamic';/.exec(policy)?.[1]
  const nonce = nonceOf(policyOf(signInPage))
  check(
    'a page comes with a Content-Security-Policy, and every script of it carries the policy’s nonce',
    nonce &&
      signInHtml.includes(`nonce="${nonce}"`) &&
      !/<script(?![^>]*\snonce="[^"]+")/.test(signInHtml) &&
      !policyOf(signInPage).includes('unsafe-eval'),
    policyOf(signInPage),
  )
  check('each page has a nonce of its own', nonceOf(policyOf(await get('/sign-in'))) !== nonce)
  const reported = await post(
    '/api/csp-report',
    JSON.stringify({
      'csp-report': {
        'document-uri': `${base}/sign-in/link?token=not-for-the-log`,
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'inline',
        disposition: 'report',
      },
    }),
    { 'content-type': 'application/csp-report' },
  )
  check(
    'what a browser reports of the policy is logged, without the page’s query',
    reported.status === 204 &&
      appLog().includes(`[csp] report: script-src-elem blocked inline on ${base}/sign-in/link (`) &&
      !appLog().includes('not-for-the-log'),
  )

  const deep = await get('/manage/social-media')
  check(
    'a link into the hub is sent to /sign-in with the page it points to',
    deep.status === 307 &&
      deep.headers.get('location') === '/sign-in?next=%2Fmanage%2Fsocial-media',
    deep.headers.get('location'),
  )
  const nextOn = async (path) => formOf(await (await get(path)).text()).get('next')
  check(
    'which the sign-in page keeps for the link it sends',
    (await nextOn('/sign-in?next=%2Fmanage%2Fsocial-media')) === '/manage/social-media',
  )
  for (const elsewhere of [
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/api/discord/connect',
  ]) {
    check(
      `and ${elsewhere} is the main page to it`,
      (await nextOn(`/sign-in?next=${encodeURIComponent(elsewhere)}`)) === '/',
    )
  }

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

  /** A page as the signed-in person gets it; React's markers between pieces of text removed. */
  const page = async (path) => {
    const response = await get(path, { cookie })
    return { status: response.status, html: (await response.text()).replaceAll('<!-- -->', '') }
  }

  console.log('The first visit')
  const first = await get('/', { cookie })
  check(
    'a first visit goes to the onboarding',
    first.status === 307 && first.headers.get('location') === '/welcome',
  )
  const welcome = await page('/welcome')
  check(
    'which greets the person',
    welcome.status === 200 && welcome.html.includes('Welcome, Smoke'),
  )
  const answers = formOf(welcome.html)
  answers.set('about', 'I am the smoke test.')
  answers.set('why', 'So that the hub works.')
  answers.set('work', 'Testing.')
  answers.set('hours', 'from_1_to_2')
  const onboarded = await post('/welcome', answers, { cookie })
  check(
    'the answers open the hub and are on the profile',
    onboarded.status === 303 &&
      onboarded.headers.get('location') === '/' &&
      sql(
        "select about, why_ai_risk, wanted_work, hours from users where email = 'smoke@example.com'",
      ) === 'I am the smoke test.|So that the hub works.|Testing.|from_1_to_2',
  )
  const home = await page('/')
  check('the hub knows who is signed in', home.status === 200 && home.html.includes('Hi Smoke'))

  console.log('Manage')
  check(
    'a volunteer has no way to add to the hub',
    !home.html.includes('Add to the hub') && (await page('/manage')).status === 404,
  )
  const asAdmin = (is) =>
    sql(`update users set is_admin = ${is} where email = 'smoke@example.com' returning is_admin`)
  asAdmin(true)
  const addPage = await page('/manage')
  check(
    'an admin has: each kind opens its form',
    addPage.status === 200 &&
      addPage.html.includes('href="/manage?kind=quest"') &&
      addPage.html.includes('href="/manage?kind=local_group"') &&
      addPage.html.includes('href="/manage?kind=vacancy"') &&
      (await page('/')).html.includes('Add to the hub'),
  )
  const newForm = await page('/manage?kind=quest')
  const adding = formOf(newForm.html, 'new-form')
  adding.set('open', 'on')
  adding.set('name', 'Social media')
  adding.set('description', 'Do it **now**')
  check(
    'the form of what is added adds nothing by being opened',
    newForm.status === 200 &&
      newForm.html.includes('People can join without applying') &&
      sql('select count(*) from groups where enrolls is null') === '0',
  )
  const added = await post('/manage?kind=quest', adding, { cookie })
  // The one group of the checks below; the quest that came with the migrations is the other.
  const group = (columns) => sql(`select ${columns} from groups where slug = 'social-media'`)
  check(
    'Create with the box ticked adds a quest that anybody joins, listed, with what the form held, and opens its page',
    added.status === 303 &&
      added.headers.get('location') === '/s/social-media' &&
      group('kind, by_application, listed, description') === 'quest|f|t|Do it **now**',
  )
  const contentForm = await page('/manage/social-media')
  const content = formOf(contentForm.html, 'manage-form')
  content.set('name', 'Social media')
  content.set('description', 'Do it **now**, <b>raw</b>: [the tool](https://example.org/tool)')
  content.set('resources', 'Kept for members')
  const filled = await post('/manage/social-media', content, { cookie })
  check(
    'Save comes back to Manage, with the content in the database',
    filled.status === 303 &&
      filled.headers.get('location') === '/manage/social-media?saved=1' &&
      group('kind, resources') === 'quest|Kept for members',
  )
  const stepForm = await page('/manage/social-media/step')
  const step1 = formOf(stepForm.html, 'step-form')
  step1.set('title', 'Message your representatives')
  step1.set('minutes', '2')
  step1.set('actionUrl', 'https://example.org/tool')
  const stepped = await post('/manage/social-media/step', step1, { cookie })
  check(
    'a step is added to its list',
    stepped.status === 303 &&
      stepped.headers.get('location') === '/manage/social-media#steps' &&
      sql('select position, title, minutes, action_url from steps') ===
        '1|Message your representatives|2|https://example.org/tool',
  )
  const manage = await page('/manage/social-media')
  check(
    'Manage lists it',
    manage.status === 200 && manage.html.includes('Message your representatives'),
  )
  // A form that stands open while somebody else saves takes nothing back: of what it sends,
  // only what its user changed is written.
  const reopened = formOf((await page('/manage/social-media')).html, 'manage-form')
  sql("update groups set resources = 'Saved by somebody else' where slug = 'social-media'")
  reopened.set('description', 'Do it **now**, <b>raw</b>: [the tool](https://example.org/tool)!')
  reopened.set('resources', 'Kept for members')
  await post('/manage/social-media', reopened, { cookie })
  check(
    'a form opened earlier writes what was changed in it, and nothing else',
    group('resources, right(description, 6)') === 'Saved by somebody else|tool)!',
  )
  sql("update groups set resources = 'Kept for members' where slug = 'social-media'")
  asAdmin(false)
  content.set('name', 'Taken over')
  const refused = await post('/manage/social-media', content, { cookie })
  check(
    'Manage is closed to a volunteer, and what they post changes nothing',
    (await page('/manage/social-media')).status === 404 &&
      refused.headers.get('location') === '/' &&
      group('name') === 'Social media',
  )

  console.log('The pages')
  const outside = await page('/s/social-media')
  check(
    'a page renders its markdown, and none of its HTML',
    outside.status === 200 &&
      outside.html.includes('<strong>now</strong>') &&
      outside.html.includes('href="https://example.org/tool"') &&
      outside.html.includes('&lt;b&gt;raw&lt;/b&gt;'),
  )
  check('what is kept for members is not on it', !outside.html.includes('Kept for members'))
  const joining = await post('/s/social-media', formOf(outside.html), { cookie })
  check(
    'Join makes a member at once',
    joining.status === 303 &&
      joining.headers.get('location') === '/s/social-media' &&
      sql('select status from memberships') === 'member',
  )
  const inside = await page('/s/social-media')
  check(
    'a member gets the member parts and their progress',
    inside.html.includes('Kept for members') && inside.html.includes('0 of 1 done'),
  )
  const step = await page('/s/social-media/1')
  check(
    'a step’s page has its action and Mark done',
    step.status === 200 &&
      step.html.includes('Open example.org') &&
      step.html.includes('Mark done'),
  )
  const marked = await post('/s/social-media/1', formOf(step.html), { cookie })
  check(
    'Mark done is recorded',
    marked.status === 303 &&
      marked.headers.get('location') === '/s/social-media/1' &&
      sql('select count(*) from step_progress') === '1',
  )
  check('the main page shows it', (await page('/')).html.includes('All steps done'))
  // Get started, the quest everyone is in, without a membership; its first step is an event.
  sql(
    "insert into groups (id, kind, enrolls, listed, name, slug, updated_at) values ('gs', 'quest', 'everyone', true, 'Get started', 'getting-started', now())",
  )
  sql(
    "insert into steps (id, group_id, position, title, is_event, action_url) values ('gs-1', 'gs', 1, 'RSVP for the call', true, 'https://example.org/luma')",
  )
  const withStart = (await page('/')).html
  check(
    'everyone is in Get started, without a click, its event up next',
    withStart.includes('Your current activities') &&
      withStart.indexOf('Get started') < withStart.indexOf('Social media') &&
      withStart.includes('RSVP for the call'),
  )
  const event = await page('/s/getting-started/1')
  check(
    'an event’s page has RSVP and “I’ve RSVPed”',
    event.status === 200 &&
      event.html.includes('href="https://example.org/luma"') &&
      event.html.includes('I’ve RSVPed') &&
      !event.html.includes('data-testid="join"'),
  )
  const rsvped = await post('/s/getting-started/1', formOf(event.html), { cookie })
  check(
    'marking it is recorded, and nobody became a member',
    rsvped.status === 303 &&
      sql("select count(*) from step_progress where step_id = 'gs-1'") === '1' &&
      sql("select count(*) from memberships where group_id = 'gs'") === '0',
  )
  for (const [path, text] of [
    ['/groups', 'No local groups yet.'],
    ['/vacancies', 'currently planning which vacancies to open'],
    ['/me/edit', 'ZIP code'],
  ]) {
    const { status, html } = await page(path)
    check(`${path} is served`, status === 200 && html.includes(text))
  }
  check('an address nobody has answers 404', (await page('/s/no-such-stream')).status === 404)
  const me = await page('/me')
  check('/me is the person’s profile', me.status === 200 && me.html.includes('Smoke Test'))

  console.log('A link into the hub')
  const linkFor = (email, next) => {
    const printed = docker(
      ...['exec', app, 'npm', 'run', '-s', 'sign-in-link', '--', email],
      ...['--create', '--name', 'Second Person'],
    )
    const token = new URL(printed).searchParams.get('token')
    return `/sign-in/link?token=${token}&next=${encodeURIComponent(next)}`
  }
  const cookieOf = (response) =>
    response.headers
      .getSetCookie()
      .map((line) => line.split(';')[0])
      .join('; ')
  const stepLink = linkFor('second@example.com', '/s/social-media/1')
  const arrived = await post(stepLink, formOf(await (await get(stepLink)).text()))
  const second = cookieOf(arrived)
  check(
    'the button of a link that was sent for from a page goes on to that page',
    arrived.status === 303 && arrived.headers.get('location') === '/s/social-media/1',
    arrived.headers.get('location'),
  )
  const held = await get('/s/social-media/1', { cookie: second })
  check(
    'the onboarding comes first, and takes the page along',
    held.status === 307 && held.headers.get('location') === '/welcome?next=%2Fs%2Fsocial-media%2F1',
    held.headers.get('location'),
  )
  const onboarding = '/welcome?next=%2Fs%2Fsocial-media%2F1'
  const answers2 = formOf(await (await get(onboarding, { cookie: second })).text())
  answers2.set('about', 'I came by a link.')
  answers2.set('why', 'A friend told me.')
  answers2.set('work', 'Anything.')
  answers2.set('hours', 'under_1')
  const through = await post(onboarding, answers2, { cookie: second })
  check(
    'and the answers open it',
    through.status === 303 && through.headers.get('location') === '/s/social-media/1',
    through.headers.get('location'),
  )
  const forgedLink = linkFor('second@example.com', '/groups')
  const forged = formOf(await (await get(forgedLink)).text())
  forged.set('next', '//evil.example/')
  const refusedNext = await post(forgedLink, forged)
  check(
    'a form that names another site signs in and goes to the main page',
    refusedNext.status === 303 &&
      refusedNext.headers.get('location') === '/' &&
      cookieOf(refusedNext).includes('session_token='),
    refusedNext.headers.get('location'),
  )
  // The checks below count on one person and one session.
  sql("delete from users where email = 'second@example.com'")

  console.log('The session')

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

  console.log('Feedback')
  const feedback = formOf(step.html, 'feedback-form')
  feedback.set('text', 'Smoke feedback')
  const sent = await post('/s/social-media/1', feedback, { cookie })
  check(
    'the feedback button’s form, sent without JavaScript, is stored with its page',
    sent.status === 200 && sql('select page from feedback') === '/s/social-media/1',
    sent.status,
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

  const out = await post('/me', formOf(me.html), { cookie })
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
