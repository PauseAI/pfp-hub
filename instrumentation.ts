// Next's server start hook: the one place that runs before the first request, with the
// runtime environment in place.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnv } = await import('./lib/env')
    try {
      validateEnv()
    } catch (error) {
      // Next would log this and serve errors from then on. Stop instead: the deploy fails at
      // once and Railway keeps the one before.
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    }
  }
}
