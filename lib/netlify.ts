import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from './env'

// The website's signup form reaches the hub through Netlify's proxy. Its redirect in the
// website's netlify.toml is marked `signed`, so Netlify adds X-Nf-Sign to every request it
// sends on: a JWS (header.claims.signature, each base64url) signed with HMAC-SHA256 and
// JOIN_SIGNING_SECRET, which the Netlify site and the hub both hold. Its claims name the site
// and an expiry (deploy_context, exp, iss, netlify_id, site_url). Nobody without the secret
// can make one, and a visitor never sees the one on their own request: a request that carries
// a valid one came through the website's proxy.

/** Why `token` is not Netlify's signature on a request of the website's proxy; null if it is. */
export function signatureFault(token: string, now = Date.now()): string | null {
  const secret = env.JOIN_SIGNING_SECRET
  if (!secret) return 'JOIN_SIGNING_SECRET is not set'
  const parts = token.split('.')
  if (parts.length !== 3) return 'not a JWS'
  const [header, claims, signature] = parts
  // Whatever algorithm the header names, only this one is computed.
  const expected = createHmac('sha256', secret).update(`${header}.${claims}`).digest()
  const given = Buffer.from(signature, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'forged'
  const exp = (decoded(claims) as { exp?: unknown } | null)?.exp
  if (typeof exp !== 'number') return 'no expiry'
  const secondsLeft = exp - now / 1000
  return secondsLeft > 0 ? null : `expired ${Math.ceil(-secondsLeft)} s ago`
}

/** A part of a JWS as the JSON it holds; null if it holds none. */
function decoded(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

/**
 * What a request's X-Nf-Sign says and whether it holds, for the log. Step 1 of two (README,
 * Who a limit counts): `join` logs this with every request and limits as before; once every
 * request of the website is seen signed, the limits follow the signature and this goes.
 */
export function signatureReport(headers: Headers, now = Date.now()): string {
  try {
    const token = headers.get('x-nf-sign')
    if (!token) return 'unsigned'
    const [header, claims] = token.split('.', 2).map(decoded) as Record<string, unknown>[]
    const fault = signatureFault(token, now)
    if (fault) {
      const seen = JSON.stringify({ alg: header?.alg, claims }).slice(0, 300)
      return `signature refused: ${fault} ${seen}`
    }
    const secondsLeft = Math.round(Number(claims.exp) - now / 1000)
    return `signed (${String(claims.deploy_context)}, ${secondsLeft} s left)`
  } catch (error) {
    return `signature not checked: ${String(error)}`
  }
}
