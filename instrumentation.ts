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
