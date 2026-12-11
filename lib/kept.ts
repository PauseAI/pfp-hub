import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ASKED_FOR } from './links'

// A form that was not saved, on its way back to its page (CLAUDE.md, Layout, 10.4). Its action
// keeps what the form held, with why nothing was saved, and leads back to the form's page with
// the id of what it kept (`sendBack`, `?kept=`); the page shows the form again with what was
// typed in every field, and the reasons (`keptFor`). Kept in this process for an hour, for
// whoever sent it alone, as the hub's one service keeps its rate limits (lib/rate-limit.ts):
// never in the database, and nothing of it counts as saved. A restart, a deploy among them,
// forgets it, and the page then says that what was typed is gone. What a signed-out visitor
// typed (the way in) is read once: an address copied from the page shows it to nobody else.

/** A form that came back, as its page reads it. */
export type Kept = {
  /** Why nothing was saved, a line each; none where the page says it in its own words. */
  said: readonly string[]
  /** What a field held as it was sent; undefined for a field the form did not send. */
  value(name: string): string | undefined
  /** Every value of a field that has several: the tags picked. */
  values(name: string): string[]
}

type Entry = {
  by: string | null
  said: string[]
  fields: [string, string][]
  at: number
  size: number
}

const HOUR = 60 * 60 * 1000
/** What is kept at most, all forms together, in characters: beyond it the oldest go first. */
const ROOM = 20_000_000

// Kept on globalThis for the same reason as the Prisma client: one store per process.
const global = globalThis as unknown as {
  keptForms?: { entries: Map<string, Entry>; size: number }
}
const store = (global.keptForms ??= { entries: new Map<string, Entry>(), size: 0 })

/** The status lines of a page, which a form that comes back no longer has. */
const STATUS = ['kept', 'error', 'saved', 'sent', 'told', '_rsc']

/** What a page says of a form whose kept text is gone: past its hour, or the hub restarted. */
export const GONE = 'What was typed is no longer kept: please type it again.'

/**
 * Why a sound form saved nothing where the data-access module refused it: its user may no
 * longer change what it changes, or that is gone.
 */
export const NO_LONGER = 'You can no longer change this.'

/**
 * Keeps what `form` held, as it was sent, for whoever sent it (`by`; null: signed out), with
 * why nothing was saved, and returns its id. Next's own fields of an action are left out.
 */
export function keep(by: { id: string } | null, form: FormData, said: readonly string[]): string {
  const fields: [string, string][] = []
  for (const [name, value] of form) {
    if (typeof value === 'string' && !name.includes('$ACTION')) fields.push([name, value])
  }
  const size = fields.reduce((sum, [name, value]) => sum + name.length + value.length, 0)
  const now = Date.now()
  // A Map keeps the order its keys were set in: the oldest first, past its hour or for room.
  for (const [id, entry] of store.entries) {
    if (entry.at > now - HOUR && store.size + size <= ROOM) break
    store.entries.delete(id)
    store.size -= entry.size
  }
  const id = randomUUID()
  store.entries.set(id, { by: by?.id ?? null, said: [...said], fields, at: now, size })
  store.size += size
  return id
}

/**
 * Back to the form, as it was sent (`form`), saying why nothing was saved (`said`): to the
 * page it was sent from, which proxy.ts names, without that page's status lines, or to `to`.
 * `by` is who sent it, null for whoever is signed out.
 */
export async function sendBack(
  by: { id: string } | null,
  form: FormData,
  said: readonly string[],
  to?: string,
): Promise<never> {
  const id = keep(by, form, said)
  const page = to ?? (await headers()).get(ASKED_FOR) ?? '/'
  const [path, hash] = page.split('#')
  const url = new URL(path, 'http://hub')
  for (const name of to === undefined ? STATUS : ['kept']) url.searchParams.delete(name)
  url.searchParams.set('kept', id)
  redirect(`${url.pathname}${url.search}${hash ? `#${hash}` : ''}`)
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The form kept under `id`, the page's `?kept=`, for the person who sent it (null: signed
 * out, whose form is read once); null for none, and for somebody else's. One that is no
 * longer kept says so (`GONE`).
 */
export function keptFor(person: { id: string } | null, id: unknown): Kept | null {
  if (typeof id !== 'string' || !ID.test(id)) return null
  const entry = store.entries.get(id)
  if (entry && entry.by !== (person?.id ?? null)) return null
  if (!entry || entry.at <= Date.now() - HOUR) {
    return { said: [GONE], value: () => undefined, values: () => [] }
  }
  if (entry.by === null) {
    store.entries.delete(id)
    store.size -= entry.size
  }
  return {
    said: entry.said,
    value: (name) => entry.fields.find(([field]) => field === name)?.[1],
    values: (name) => entry.fields.filter(([field]) => field === name).map(([, value]) => value),
  }
}

/** For tests. */
export function forgetKept(): void {
  store.entries.clear()
  store.size = 0
}
