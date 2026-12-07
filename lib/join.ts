import { isIP } from 'node:net'
import { after } from 'next/server'
import { recordSignup } from '@/data/signups'
import { SignatureAlarmEmail, signatureAlarmSubject } from '@/emails/signature'
import { tellAdmins } from './admin-alarm'
import { readBody } from './body'
import { peerOf } from './client-ip'
import { normalizeEmail } from './email-address'
import { env } from './env'
import { visitorOf } from './netlify'
import { mirrorSignup } from './newsletter'
import { allow } from './rate-limit'
import { deliverSignInLink } from './sign-in'
import { nameTooLong, oneLine } from './text'
import { verifyTurnstile } from './turnstile'
import { sendWelcome } from './welcome'
import { isZip, stateOfZip } from './zip'

// The website's signup form posts here through Netlify's proxy (Spec 4), by the page's script:
// name, email, zip, _gotcha (a honeypot), optionally src, volunteer (`yes` where "I want to
// volunteer" was chosen, `no` where "I only want to stay informed" was: kept with a new signup,
// data/signups.ts), and Turnstile's token once it is on (cf-turnstile-response,
// lib/turnstile.ts); as form data or JSON. The answers are
// the contract the website was built against: {"ok":true}, or {"ok":false,"error":…} with 400,
// 429 or 500; a post the browser makes itself is sent back to the form (`handleJoin`).

const MAX_BODY_BYTES = 16 * 1024

const DAY = 24 * 60 * 60 * 1000
// One visitor of the website, whom a request that Netlify signed names (lib/netlify.ts). A
// person signs up once, a lecture hall behind one address still can, and a script from one
// address stops here. Every request counts, also one for an address the hub has: an allowance
// that such a request left alone would tell whether an address is known (CLAUDE.md, rule 8).
// The visitors share no limit: no few of them can use up what the others need.
const PER_VISITOR = { limit: 60, windowMs: DAY }
// One address that connected to Railway with a request Netlify did not sign for the website:
// it did not come from the website's form, whatever it says of itself. Nobody who signs up
// does that.
const WITHOUT_NETLIFY = { limit: 5, windowMs: DAY }
// Per email address there is nothing to count here: an address is recorded once
// (data/signups.ts), and sending it again mails a sign-in link, which `deliverSignInLink`
// counts per inbox as it does the sign-in page's.

const FIELDS = [
  'name',
  'email',
  'zip',
  'src',
  'volunteer',
  '_gotcha',
  'cf-turnstile-response',
] as const
type Fields = Record<(typeof FIELDS)[number], string>

/**
 * The form's fields, each as one line of text; null if the body cannot be read as a form: it
 * is longer than a signup can be, it broke off, or it is none.
 */
async function readFields(request: Request): Promise<Fields | null> {
  const type = request.headers.get('content-type') ?? ''
  try {
    const body = await readBody(request, MAX_BODY_BYTES)
    if (!body) return null
    const raw: unknown = type.includes('application/json')
      ? JSON.parse(new TextDecoder().decode(body))
      : Object.fromEntries(
          await new Response(new Uint8Array(body), {
            headers: { 'content-type': type },
          }).formData(),
        )
    if (typeof raw !== 'object' || raw === null) return null
    const sent = new Map(Object.entries(raw))
    return Object.fromEntries(FIELDS.map((name) => [name, oneLine(sent.get(name))])) as Fields
  } catch {
    return null
  }
}

/**
 * Tells the admins, once a day at most, that a caller was refused without Netlify's signature
 * or that a signature did not hold: if the website's own requests lost it, its visitors are
 * held to the limit of callers without Netlify, and nothing else would say so (README, Who a
 * limit counts, 4).
 */
async function alarm(what: 'refused' | 'signature'): Promise<void> {
  await tellAdmins(
    'join-signature',
    signatureAlarmSubject,
    async () => SignatureAlarmEmail({ what }),
    '[join] the admins could not be told of the signature',
  )
}

async function welcome(email: string): Promise<void> {
  try {
    if ((await sendWelcome(email)) === 'capped') {
      console.warn('[join] the hourly cap of welcome emails is reached: the catch-up sends it')
    }
  } catch (error) {
    // The hourly catch-up (instrumentation.ts) sends it again.
    console.error('[join] the welcome email could not be sent', error)
  }
}

/**
 * `later` runs work after the response (`after()`; tests pass their own): here the newsletter
 * mirror of a new signup and, once the hub is live, its welcome email, or for an address the
 * hub has a sign-in link, which therefore can neither fail nor slow down the signup.
 */
export async function handleJoin(
  request: Request,
  later: (task: () => Promise<void>) => void = after,
): Promise<Response> {
  // Counted by what the caller cannot vary: the visitor Netlify vouches for, or else the peer.
  const visitor = visitorOf(request.headers)
  const allowed = visitor
    ? allow('join:visitor', visitor, PER_VISITOR)
    : allow('join:peer', peerOf(request.headers), WITHOUT_NETLIFY)
  if (!allowed) {
    console.warn(`[join] rate-limited by ${visitor ? 'visitor' : 'peer'}`)
    if (!visitor) later(() => alarm('refused'))
    return Response.json({ ok: false, error: 'rate limited' }, { status: 429 })
  }
  // A signature that is there and does not hold (lib/netlify.ts logs why).
  if (!visitor && request.headers.has('x-nf-sign')) later(() => alarm('signature'))

  const fields = await readFields(request)
  if (!fields) return Response.json({ ok: false, error: 'bad request' }, { status: 400 })

  // A post that asks for a page is the browser's own, not the page's script's, which asks for
  // JSON. From 2026-11-21 to 11-29 all 72 such posts were a bot's that typed strangers'
  // addresses into the form, and none of the 129 of people (README, Who a limit counts, 6).
  // Recorded nowhere; back to the form, so that whoever's script failed sees it again.
  if ((request.headers.get('accept') ?? '').includes('text/html')) {
    console.warn("[join] refused: posted without the website's script")
    return new Response(null, { status: 303, headers: { Location: '/join' } })
  }

  // Honeypot filled in: a bot, or perhaps a browser's autofill. Pretend it worked.
  if (fields._gotcha) {
    console.warn('[join] honeypot filled in')
    return Response.json({ ok: true })
  }

  // Turnstile, while its secret is set (README, Who a limit counts, 7): a token the widget gave
  // no person is refused, and the form asks to try again. Where Cloudflare cannot tell, the
  // signup goes through: an outage of Cloudflare, or a wrong secret, loses nobody.
  const secret = env.TURNSTILE_SECRET_KEY
  if (secret) {
    // Of an IPv6 visitor `visitorOf` gives the /48, which is no address to name.
    const remoteip = visitor && isIP(visitor) ? visitor : null
    const verdict = await verifyTurnstile(secret, fields['cf-turnstile-response'], remoteip)
    if (verdict.outcome === 'refused') {
      console.warn(`[join] refused: Turnstile ${verdict.codes.join(', ') || 'gave no reason'}`)
      return Response.json({ ok: false, error: 'turnstile' }, { status: 400 })
    }
    if (verdict.outcome === 'unavailable') console.warn(`[turnstile] unavailable: ${verdict.why}`)
  }

  const email = normalizeEmail(fields.email)
  const { name, zip, src } = fields
  if (!email) return Response.json({ ok: false, error: 'invalid email' }, { status: 400 })
  if (!isZip(zip)) return Response.json({ ok: false, error: 'invalid zip' }, { status: 400 })
  if (nameTooLong(name)) {
    return Response.json({ ok: false, error: 'invalid name' }, { status: 400 })
  }

  try {
    const signup = {
      email,
      name,
      zip,
      state: stateOfZip(zip),
      source: Array.from(src).slice(0, 100).join('') || null,
      wantsToVolunteer: fields.volunteer === 'yes',
    }
    const outcome = await recordSignup(signup)
    console.log(`[join] ${outcome}, ${visitor ? 'through Netlify' : 'not through Netlify'}`)
    // A known address changes nothing, in MailerLite neither. Once the hub is live it gets a
    // sign-in link, which names nobody (Spec 4), or the welcome email worded for an account
    // that carries a direct link's invitation, which greets by the name it had (rule 25):
    // whoever signs up again is let in, and the answer is the same as for a new address
    // (CLAUDE.md, rule 8).
    if (outcome === 'created') {
      later(() => mirrorSignup(signup))
      if (env.HUB_LIVE) later(() => welcome(email))
    } else if (env.HUB_LIVE) {
      later(() => deliverSignInLink(email, { signedUpAgain: true }))
    }
  } catch (error) {
    console.error('[join] database', error)
    return Response.json({ ok: false, error: 'database' }, { status: 500 })
  }
  return Response.json({ ok: true })
}

// A direct link's page (the project ",create hub v2", Spec 8): whoever opens it signed out
// signs up or in right there, through `join`: the same checks, the newsletter, and a limit of
// its own, since the page is the hub's and no request to it comes through Netlify. Only who
// holds a link that still lets people in reaches it, and an event's attendees may all sit
// behind one address: as many a day as one visitor of the website has.
const PER_LINK_PEER = { limit: 60, windowMs: DAY }

export type LinkSignup = { name: string; email: string; zip: string }

/**
 * The form of a direct link's page: name, email, ZIP code; null unless all three are sound, the
 * name of `NAME_MAX` characters at most (lib/text.ts), as the website's form takes it.
 */
export function readLinkSignup(form: FormData): LinkSignup | null {
  const name = oneLine(form.get('name'))
  const email = normalizeEmail(oneLine(form.get('email')))
  const zip = oneLine(form.get('zip'))
  if (!name || nameTooLong(name) || !email || !isZip(zip)) return null
  return { name, email, zip }
}

/** Whether this caller may sign up on a direct link's page once more today. */
export function admitLinkSignup(peer: string): boolean {
  return allow('join:link', peer, PER_LINK_PEER)
}

/**
 * Signs somebody up, or in, on the page of the direct link `link`: a new address is recorded
 * as the website's form records one, and mirrored to the newsletter; a known one changes
 * nothing. Either way the address gets one email, a sign-in link that carries the link's
 * invitation and leads back to its page (`next`): whoever proves the address with it is let
 * into the hub. No welcome email follows. Runs after the response, like everything that
 * depends on whether an address is known (CLAUDE.md, rule 8).
 */
export async function joinByLink(
  link: { id: string },
  next: string,
  { name, email, zip }: LinkSignup,
): Promise<void> {
  try {
    const signup = { email, name, zip, state: stateOfZip(zip), source: 'direct-link' }
    const outcome = await recordSignup({ ...signup, welcomedAt: new Date() })
    console.log(`[join] ${outcome}, through a direct link`)
    if (outcome === 'created') await mirrorSignup(signup)
  } catch (error) {
    console.error('[join] database', error)
    return
  }
  await deliverSignInLink(email, { next, directLinkId: link.id })
}
