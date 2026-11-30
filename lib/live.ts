// The signal of messaging (the vault's project ",implement messaging in the hub", Spec 24): a
// page that shows messages keeps one connection to the hub open (app/api/messages/live), over
// which it hears that something changed, never what, and then asks for a fresh render. Here is
// who listens and for what, in this process's memory, and when each thing last changed, by
// this process's clock. Whatever writes into a conversation says so with `signal`
// (data/messages.ts), so that no caller forgets to.
//
// The connection is server-sent events. It says `changed`; `beat`, every `BEAT`, so that data
// flows and the page knows the connection is alive; and `gone`, to whoever gets no signal,
// after which the page stops asking. The hub lets each connection go after `LIFETIME`, and the
// page opens the next: no connection outlives what a proxy in front of the hub allows.
//
// One server process (Spec 28): a second one would not hear what the first is told. README,
// Messaging, says what it would need.

/** What changes: a channel, by its group's id. */
type Topic = string
type Listener = () => void

type Live = {
  listeners: Map<Topic, Set<Listener>>
  /** How many connections each person holds open. */
  held: Map<string, number>
  /** When something last changed in a topic. */
  changed: Map<Topic, number>
  /** When this process began to keep `changed`: of what was before, it knows nothing. */
  since: number
}

// One for the process, whichever bundle asks first: Next builds a route handler and the
// actions apart, and the dev server reloads modules (as data/prisma.ts).
const globalForLive = globalThis as unknown as { live?: Live }
const live = (globalForLive.live ??= {
  listeners: new Map(),
  held: new Map(),
  changed: new Map(),
  since: Date.now(),
})

/** What one person holds open at most: a browser with a dozen tabs. Another one is refused. */
export const HELD_AT_MOST = 12

/** Says that something changed in `topic`: whoever listens for it hears so at once. */
export function signal(topic: Topic): void {
  live.changed.set(topic, Date.now())
  for (const listener of live.listeners.get(topic) ?? []) {
    try {
      listener()
    } catch {
      // A connection that is gone: its own end takes it off the list.
    }
  }
}

/**
 * Listens for a change in any of `topics`, as one connection of the person with `personId`.
 * Answers with what ends it, which is to be called once; null where the person holds
 * `HELD_AT_MOST` open already.
 */
export function listen(personId: string, topics: Topic[], listener: Listener): (() => void) | null {
  const held = live.held.get(personId) ?? 0
  if (held >= HELD_AT_MOST) return null
  live.held.set(personId, held + 1)
  for (const topic of topics) {
    const listeners = live.listeners.get(topic) ?? new Set()
    live.listeners.set(topic, listeners.add(listener))
  }
  return () => {
    const left = (live.held.get(personId) ?? 1) - 1
    if (left > 0) live.held.set(personId, left)
    else live.held.delete(personId)
    for (const topic of topics) {
      const listeners = live.listeners.get(topic)
      listeners?.delete(listener)
      if (listeners?.size === 0) live.listeners.delete(topic)
    }
  }
}

/**
 * Whether something changed in any of `topics` since `moment`, a time of this process's clock
 * that a page was rendered at or last heard from the hub. Yes too where this process cannot
 * know: it began after that moment (a deploy, a restart).
 */
export function changedSince(topics: Topic[], moment: number): boolean {
  if (moment < live.since) return true
  return topics.some((topic) => (live.changed.get(topic) ?? 0) >= moment)
}

/** How many connections the hub holds open. */
export function heldOpen(): number {
  let all = 0
  for (const held of live.held.values()) all += held
  return all
}

/** How often a connection says that it is there: well inside the minutes a proxy lets one stay silent. */
export const BEAT = 20_000
/** How long the hub holds a connection before it lets it go. */
export const LIFETIME = 20 * 60_000

const HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  // Not compressed and not kept back by a proxy: each word goes out as it is said.
  'Cache-Control': 'no-cache, no-transform',
  'X-Accel-Buffering': 'no',
}

const encoder = new TextEncoder()
const word = (name: 'changed' | 'beat' | 'gone') => encoder.encode(`event: ${name}\ndata:\n\n`)

/** The answer to whoever gets no signal: signed out, or without messaging. */
export function gone(): Response {
  return new Response(word('gone'), { headers: HEADERS })
}

/**
 * A connection of the person with `personId`, as the answer to its request: it says `changed`
 * whenever something changes in one of `topics`, until the browser goes (`left`) or its time is
 * up. Its first word says whether anything changed since `since`, the moment the page was
 * rendered at: what the page missed between its render and now, or while its connection was
 * away.
 */
export function connection(
  personId: string,
  topics: Topic[],
  since: number,
  left: AbortSignal,
): Response {
  let end: (why: string) => void = () => {}
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const began = Date.now()
      let ended = false
      const say = (name: Parameters<typeof word>[0]) => {
        try {
          controller.enqueue(word(name))
        } catch {
          end('it took no more')
        }
      }
      const stop = listen(personId, topics, () => say('changed'))
      if (!stop) {
        console.warn('[live] refused: one person holds too many open')
        controller.enqueue(word('gone'))
        controller.close()
        return
      }
      const beat = setInterval(() => say('beat'), BEAT)
      const life = setTimeout(() => end('its time was up'), LIFETIME)
      end = (why) => {
        if (ended) return
        ended = true
        stop()
        clearInterval(beat)
        clearTimeout(life)
        try {
          controller.close()
        } catch {
          // Closed already, from the other end.
        }
        const seconds = Math.round((Date.now() - began) / 1000)
        console.log(`[live] closed after ${seconds} s: ${why}; ${heldOpen()} open`)
      }
      left.addEventListener('abort', () => end('the browser went'))
      say(changedSince(topics, since) ? 'changed' : 'beat')
    },
    cancel() {
      end('the browser went')
    },
  })
  return new Response(stream, { headers: HEADERS })
}

/** For the tests: nobody listens, nothing has changed, and the process begins at `since`. */
export function resetLive(since = Date.now()): void {
  live.listeners.clear()
  live.held.clear()
  live.changed.clear()
  live.since = since
}
