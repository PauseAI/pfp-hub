import { after } from 'next/server'
import { recordSignup } from '@/data/signups'
import { callerOf } from './client-ip'
import { normalizeEmail } from './email-address'
import { env } from './env'
import { signatureReport } from './netlify'
import { mirrorSignup } from './newsletter'
import { allow } from './rate-limit'
import { oneLine } from './text'
import { sendWelcome } from './welcome'
import { isZip, stateOfZip } from './zip'

// The website's signup form posts here through Netlify's proxy (Spec 4): name, email, zip,
// _gotcha (a honeypot), optionally src; as form data or JSON. The answers are the contract
// the website was built against: {"ok":true}, or for a form sent without JavaScript a
// redirect to the confirmation; {"ok":false,"error":…} with 400, 429 or 500 otherwise.

const CONFIRMATION_URL = 'https://peopleforapause.org/join#joined'
const MAX_BODY_BYTES = 16 * 1024

const TEN_MINUTES = 10 * 60 * 1000
// One address that connected to Railway. For the website's form that is Netlify's proxy,
// which carries every visitor at once: this has to stay far above a mailing's busiest ten
// minutes. It is also all that holds back a caller who skips Netlify and names a new visitor
// with every request.
const PER_PEER = { limit: 1000, windowMs: TEN_MINUTES }
// One visitor, where Netlify names them. A lecture hall signs up from one address.
const PER_VISITOR = { limit: 100, windowMs: TEN_MINUTES }
// Per address there is nothing to count: an address is recorded once (data/signups.ts), and
// sending it again does nothing.

function answer(request: Request, status: number, body: { ok: boolean; error?: string }) {
  const wantsPage = (request.headers.get('accept') ?? '').includes('text/html')
  if (wantsPage && status < 400) {
    return new Response(null, { status: 303, headers: { Location: CONFIRMATION_URL } })
  }
  return Response.json(body, { status })
}

/** The body, or null if it is longer than a signup can be. */
async function readBody(request: Request): Promise<Buffer | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = request.body?.getReader()
  for (let next = await reader?.read(); next && !next.done; next = await reader?.read()) {
    size += next.value.length
    if (size > MAX_BODY_BYTES) {
      await reader?.cancel()
      return null
    }
    chunks.push(next.value)
  }
  return Buffer.concat(chunks)
}

const FIELDS = ['name', 'email', 'zip', 'src', '_gotcha'] as const
type Fields = Record<(typeof FIELDS)[number], string>

/** The form's fields, each as one line of text; null if the body cannot be read as a form. */
async function readFields(request: Request): Promise<Fields | null> {
  const body = await readBody(request)
  if (!body) return null
  const type = request.headers.get('content-type') ?? ''
  try {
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
 * mirror of a new signup and, once the hub is live, its welcome email, which therefore can
 * neither fail nor slow down the signup.
 */
export async function handleJoin(
  request: Request,
  later: (task: () => Promise<void>) => void = after,
): Promise<Response> {
  const { peer, visitor } = callerOf(request.headers)
  // Only logged yet (lib/netlify.ts): the limits below do not ask for Netlify's signature.
  console.log(
    `[join] ${visitor ? 'through Netlify' : 'not through Netlify'}, ${signatureReport(request.headers)}`,
  )
  // The peer first: it cannot be forged, so a refused caller creates no further counters.
  const limited =
    (!allow('join:peer', peer, PER_PEER) && 'peer') ||
    (visitor !== null && !allow('join:visitor', visitor, PER_VISITOR) && 'visitor')
  if (limited) {
    console.warn(`[join] rate-limited by ${limited}`)
    return answer(request, 429, { ok: false, error: 'rate limited' })
  }

  const fields = await readFields(request)
  if (!fields) return answer(request, 400, { ok: false, error: 'bad request' })

  // Honeypot filled in: a bot. Pretend it worked.
  if (fields._gotcha) return answer(request, 200, { ok: true })

  const email = normalizeEmail(fields.email)
  const { name, zip, src } = fields
  if (!email) return answer(request, 400, { ok: false, error: 'invalid email' })
  if (!isZip(zip)) return answer(request, 400, { ok: false, error: 'invalid zip' })
  if (name.length > 100) return answer(request, 400, { ok: false, error: 'invalid name' })

  try {
    const signup = {
      email,
      name,
      zip,
      state: stateOfZip(zip),
      source: Array.from(src).slice(0, 100).join('') || null,
    }
    const outcome = await recordSignup(signup)
    console.log(`[join] ${outcome}, ${visitor ? 'through Netlify' : 'not through Netlify'}`)
    // A known address changes nothing, in MailerLite neither, and gets no mail (rule 8).
    if (outcome === 'created') {
      later(() => mirrorSignup(signup))
      if (env.HUB_LIVE) later(() => welcome(email))
    }
  } catch (error) {
    console.error('[join] database', error)
    return answer(request, 500, { ok: false, error: 'database' })
  }
  return answer(request, 200, { ok: true })
}
