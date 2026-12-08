// Next's server start hook: the one place that runs before the first request, with the
// runtime environment in place.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { env, validateEnv } = await import('./lib/env')
    try {
      validateEnv()
    } catch (error) {
      // Next would log this and serve errors from then on. Stop instead: the deploy fails at
      // once and Railway keeps the one before.
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    }
    // Where messaging's switch stands, before the first page: whoever a change of it gave
    // messaging counts from now (the vault's project ",implement messaging in the hub", Spec 7
    // and 34; data/messages.ts). A start that cannot note it serves all the same.
    const { noteSwitch } = await import('./data/messages')
    await noteSwitch().catch((error: unknown) =>
      console.error('[messages] noting the switch failed', error),
    )
    // Deletes, once an hour, what whoever was rejected 30 days ago wrote (the project ",create
    // hub v2", Spec 7; data/hub.ts).
    const { forgetRejected } = await import('./data/hub')
    const forget = () =>
      forgetRejected()
        .then((people) => people && console.log(`[hub] deleted what ${people} rejected wrote`))
        .catch((error: unknown) => console.error('[hub] deleting what the rejected wrote', error))
    void forget()
    setInterval(forget, HOUR)
    // Told to stop (a deploy, some seconds after the new process took over), the hub lets go of
    // the connections of Messages' signal at once: their pages open the next on the new process
    // (lib/live.ts, `endAll`). Next's own handler stops the server after it.
    const { endAll } = await import('./lib/live')
    process.once('SIGTERM', () => endAll('the hub stops'))
    // Messaging's one loop, every minute (the vault's project ",implement messaging in the hub",
    // Spec 26; lib/message-emails.ts): the hub's line of a task past its day, and the emails. Its
    // state is in the database, so that a deploy's two processes, which run side by side for
    // some seconds, neither lose nor double an email. One run at a time in a process.
    const { EVERY, runMessaging } = await import('./lib/message-emails')
    let running = false
    setInterval(() => {
      if (running) return
      running = true
      runMessaging()
        .then((ran) => (ran.lines || ran.sent || ran.failed) && console.log('[messages] loop', ran))
        .catch((error: unknown) => console.error('[messages] the loop failed', error))
        .finally(() => (running = false))
    }, EVERY)
    // The email of new local circles near each member, every minute (rule 69 of data/rules.ts;
    // lib/circle-digests.ts): its state is in the database too. One run at a time in a process.
    const circles = await import('./lib/circle-digests')
    let circling = false
    setInterval(() => {
      if (circling) return
      circling = true
      circles
        .runDigests()
        .then((ran) => (ran.sent || ran.failed) && console.log('[circles] loop', ran))
        .catch((error: unknown) => console.error('[circles] the loop failed', error))
        .finally(() => (circling = false))
    }, circles.EVERY)
    if (env.HUB_LIVE) {
      // Welcomes, once an hour, those whom `join` left over the cap or whose mail failed.
      const { welcomeEveryone } = await import('./lib/welcome')
      setInterval(() => {
        welcomeEveryone()
          .then((counts) => counts.sent && console.log('[welcome] catch-up', counts))
          .catch((error: unknown) => console.error('[welcome] catch-up failed', error))
      }, HOUR)
    }
  }
}

const HOUR = 60 * 60 * 1000
