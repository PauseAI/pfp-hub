// Next's server start hook: the one place that runs before the first request, with the
// runtime environment in place.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnv } = await import('./lib/env')
    validateEnv()
  }
}
