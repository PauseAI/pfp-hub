export type Limit = { limit: number; windowMs: number }

// Each bucket's callers with the times of their counted requests, in the order of their last
// request (a Map keeps the order its keys were set in). Kept on globalThis for the same reason
// as the Prisma client: one store per process.
const globalForLimits = globalThis as unknown as {
  rateLimitBuckets?: Map<string, Map<string, number[]>>
}
const buckets = (globalForLimits.rateLimitBuckets ??= new Map<string, Map<string, number[]>>())

/** How many callers a bucket remembers. */
const MAX_CALLERS = 50_000
let lastWarned = 0

/**
 * Sliding-window limiter: true, and the request counted, while `key` has made fewer than
 * `limit` requests in the window. The counts live in this process: they reset on a deploy and
 * are not shared between instances, which is enough to slow down floods and mail abuse on the
 * hub's one service.
 *
 * A bucket remembers `MAX_CALLERS` callers, each bucket its own, so a flood in one takes no
 * room from another. A full one forgets the caller who has been quiet longest and refuses
 * nobody for being full: a count kept for a day must not shut every new caller out for a day.
 * So whoever has more addresses than a bucket holds is held back by none of its counts.
 */
export function allow(bucket: string, key: string, { limit, windowMs }: Limit): boolean {
  const now = Date.now()
  let callers = buckets.get(bucket)
  if (!callers) buckets.set(bucket, (callers = new Map()))
  const times = (callers.get(key) ?? []).filter((time) => time > now - windowMs)
  const allowed = times.length < limit
  if (allowed) times.push(now)
  // Set anew, the caller is the bucket's last: its first is the one quiet longest.
  callers.delete(key)
  if (times.length > 0) {
    if (callers.size >= MAX_CALLERS) {
      // Room for one. Said once a minute at most, and only if a count that still ran went.
      const [quietest, counted] = callers.entries().next().value!
      callers.delete(quietest)
      if (counted[counted.length - 1] > now - windowMs && now - lastWarned >= 60_000) {
        lastWarned = now
        console.warn(`[rate-limit] ${bucket} is full: it forgets callers whose counts still run`)
      }
    }
    callers.set(key, times)
  }
  return allowed
}

/** For tests. */
export function resetRateLimits(): void {
  buckets.clear()
  lastWarned = 0
}
