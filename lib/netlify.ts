import { createHmac, timingSafeEqual } from 'node:crypto'
import { addressIn } from './client-ip'
import { env } from './env'

// The website's signup form reaches the hub through Netlify's proxy. Its redirect in the
// website's netlify.toml is marked `signed`, so Netlify adds X-Nf-Sign to every request it
// sends on: a JWS (header.claims.signature, each base64url) signed with HMAC-SHA256 and
// JOIN_SIGNING_SECRET, which the Netlify site and the hub both hold. Its claims name the site
// and an expiry (deploy_context, exp, iss, netlify_id, site_url). Nobody without the secret
// can make one, and a visitor never sees the one on their own request: a request that carries
// a valid one came through the website's proxy.

/**
 * The website's visitor, on a request that Netlify's proxy signed; null on every other one.
 * Netlify names the visitor in X-Nf-Client-Connection-Ip and writes that header itself,
 * whatever the visitor sent under its name. From a caller without the signature the header
 * is a claim, and counts for nothing.
 */
export function visitorOf(headers: Headers): string | null {
  const token = headers.get('x-nf-sign')
  if (!token) return null
  const fault = signatureFault(token)
  if (fault) {
    // On a request of the website: the secret differs between Netlify and the hub, or
    // Netlify signs differently. Until that is repaired the website's visitors count as
    // callers without Netlify (lib/join.ts).
    console.warn(`[netlify] signature refused: ${fault}`)
    return null
  }
  const visitor = addressIn(headers.get('x-nf-client-connection-ip'))
  if (!visitor) console.warn('[netlify] a signed request names no visitor')
  return visitor
}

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
