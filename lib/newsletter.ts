import { createHmac, timingSafeEqual } from 'node:crypto'
import { markUnsubscribed, type Subscriber } from '@/data/newsletter'
import { readBody } from './body'
import { env } from './env'

// The newsletter mirror (Spec 25): everyone who signs up is a subscriber in MailerLite's group
// "People for a Pause", and an unsubscribe there sets the flag on the profile. Postgres stays
// the source of truth; MailerLite only receives. Nothing here may hold up or fail a signup:
// `join` calls `mirror` after its response, and a failure is logged (rerun
// `npm run mirror-newsletter`, which mirrors everyone again).
//
// What MailerLite does (tested against the account, 2026-11-10): a subscriber added through
// the API is `active` at once, without a confirmation email; the account has no automation.
// An address that unsubscribed there cannot be added again through the API (422 "This
// subscriber is unsubscribed and cannot be imported", even with `status: active`): only the
// person can resubscribe, through a MailerLite form. The journalists' group is never touched.

export const MAILERLITE_API = 'https://connect.mailerlite.com/api'
/** The group "People for a Pause". */
export const NEWSLETTER_GROUP_ID = '199355297595131150'
const TIMEOUT_MS = 10_000
/** A webhook's body: far above one event's. */
const MAX_BODY_BYTES = 1024 * 1024

export type MirrorOutcome = 'subscribed' | 'unsubscribed' | 'skipped'

type Fetch = typeof fetch
let fetcher: Fetch = (...args) => fetch(...args)

/** Replaces the HTTP client (tests); `undefined` restores `fetch`. */
export function setNewsletterFetch(next: Fetch | undefined): void {
  fetcher = next ?? ((...args) => fetch(...args))
}

/**
 * Adds or updates the person in the group. Someone who unsubscribed in MailerLite stays
 * unsubscribed, and gets the flag. Throws if MailerLite cannot be reached or refuses otherwise.
 */
export async function mirror(person: Subscriber): Promise<MirrorOutcome> {
  const key = env.MAILERLITE_API_KEY
  if (!key) return 'skipped'
  const fields: Record<string, string> = {}
  if (person.name) fields.name = person.name
  if (person.state) fields.state = person.state
  if (person.zip) fields.z_i_p = person.zip
  const response = await fetcher(`${MAILERLITE_API}/subscribers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: person.email, fields, groups: [NEWSLETTER_GROUP_ID] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const body = (await response.json().catch(() => null)) as {
    data?: { status?: string }
    errors?: { email?: string[] }
  } | null
  const unsubscribed =
    body?.data?.status === 'unsubscribed' ||
    (response.status === 422 && !!body?.errors?.email?.some((e) => /unsubscribed/i.test(e)))
  if (unsubscribed) {
    await markUnsubscribed(person.email)
    return 'unsubscribed'
  }
  if (!response.ok) throw new Error(`MailerLite answered ${response.status}`)
  return 'subscribed'
}

/** For `join`: mirrors a new signup and logs instead of throwing. */
export async function mirrorSignup(person: Subscriber): Promise<void> {
  try {
    const outcome = await mirror(person)
    if (outcome !== 'subscribed') console.log(`[newsletter] ${outcome}`)
  } catch (error) {
    console.error('[newsletter] a signup could not be mirrored to MailerLite', error)
  }
}

/**
 * The subscriber with this address, found or not: MailerLite's id and the names of their
 * groups. Throws if MailerLite cannot be reached or refuses.
 */
export async function findSubscriber(
  email: string,
): Promise<{ id: string; status: string; groups: string[] } | null> {
  const key = env.MAILERLITE_API_KEY
  if (!key) throw new Error('MAILERLITE_API_KEY is not set')
  const response = await fetcher(`${MAILERLITE_API}/subscribers/${encodeURIComponent(email)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`MailerLite answered ${response.status}`)
  const { data } = (await response.json()) as {
    data: { id: string; status: string; groups?: { name: string }[] }
  }
  return { id: data.id, status: data.status, groups: (data.groups ?? []).map((g) => g.name) }
}

/**
 * MailerLite's Forget: erases the subscriber with all their data within 30 days, from every
 * group (Delete would keep the data). Throws if MailerLite refuses.
 */
export async function forgetSubscriber(id: string): Promise<void> {
  const key = env.MAILERLITE_API_KEY
  if (!key) throw new Error('MAILERLITE_API_KEY is not set')
  const response = await fetcher(`${MAILERLITE_API}/subscribers/${encodeURIComponent(id)}/forget`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(`MailerLite answered ${response.status} to Forget`)
  }
}

/** Whether `signature` (the `Signature` header) is the HMAC-SHA256 of the raw body. */
export function validSignature(rawBody: string, signature: string | null): boolean {
  const secret = env.MAILERLITE_WEBHOOK_SECRET
  if (!secret || !signature) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  const given = Buffer.from(signature, 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

type Event = { event?: string; type?: string; email?: string; subscriber?: { email?: string } }

/** The addresses that unsubscribed, from a webhook's body: one event, or a batch of them. */
export function unsubscribedEmails(payload: unknown): string[] {
  if (typeof payload !== 'object' || payload === null) return []
  const { events } = payload as { events?: unknown }
  const list = (Array.isArray(events) ? events : [payload]) as Event[]
  return list
    .filter((e) => (e?.event ?? e?.type) === 'subscriber.unsubscribed')
    .map((e) => e.email ?? e.subscriber?.email)
    .filter((email): email is string => typeof email === 'string')
}

/** MailerLite's webhook (`/api/newsletter/webhook`): answers 401 to an unsigned request. */
export async function handleNewsletterWebhook(request: Request): Promise<Response> {
  // Anybody can post here: nothing is read beyond the limit before the signature is checked.
  const body = await readBody(request, MAX_BODY_BYTES)
  if (!body) return Response.json({ ok: false }, { status: 413 })
  const raw = new TextDecoder().decode(body)
  if (!validSignature(raw, request.headers.get('signature'))) {
    // Signed but refused: the secret or the way MailerLite signs has changed, and every
    // unsubscribe is lost until it is fixed (`npm run mirror-newsletter` catches them up).
    if (request.headers.get('signature')) console.warn('[newsletter] webhook signature refused')
    return Response.json({ ok: false }, { status: 401 })
  }
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }
  for (const email of unsubscribedEmails(payload)) {
    const known = await markUnsubscribed(email)
    console.log(`[newsletter] unsubscribed${known ? '' : ', nobody in the hub'}`)
  }
  return Response.json({ ok: true })
}
