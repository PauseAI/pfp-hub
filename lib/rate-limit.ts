export type Limit = { limit: number; windowMs: number }

type Counter = { times: number[]; windowMs: number }

// Kept on globalThis for the same reason as the Prisma client: one store per process.
const globalForLimits = globalThis as unknown as { rateLimitCounters?: Map<string, Counter> }
const counters = (globalForLimits.rateLimitCounters ??= new Map<string, Counter>())

const MAX_COUNTERS = 50_000
let lastSweep = 0

/**
 * Sliding-window limiter: true, and the request counted, while `key` has made fewer than
 * `limit` requests in the window. The counts live in this process: they reset on a deploy and
 * are not shared between instances, which is enough to slow down floods and mail abuse on the
 * hub's one service.
 *
 * A counter is only ever dropped once its window has passed. If the store is full of live
 * ones, a key it does not know is refused: a flood of new keys must not push out the counts
 * that hold the flood back. Callers check the key an attacker cannot vary (the peer) first.
 */
export function allow(bucket: string, key: string, { limit, windowMs }: Limit): boolean {
  const now = Date.now()
  const id = `${bucket}:${key}`
  const known = counters.get(id)
  if (!known && counters.size >= MAX_COUNTERS && !makeRoom(now)) return false
  const times = (known?.times ?? []).filter((time) => time > now - windowMs)
  const allowed = times.length < limit
  if (allowed) times.push(now)
  if (times.length > 0) counters.set(id, { times, windowMs })
  else counters.delete(id)
  return allowed
}

/** Drops the counters whose window has passed, at most once a second; false if none had. */
function makeRoom(now: number): boolean {
  if (now - lastSweep >= 1000) {
    lastSweep = now
    for (const [id, { times, windowMs }] of counters) {
      if (times[times.length - 1] <= now - windowMs) counters.delete(id)
    }
    if (counters.size >= MAX_COUNTERS) console.warn('[rate-limit] the store is full: refusing')
  }
  return counters.size < MAX_COUNTERS
}

/** For tests. */
export function resetRateLimits(): void {
  counters.clear()
  lastSweep = 0
}
