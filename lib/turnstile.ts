// Cloudflare Turnstile on the website's signup form (README, Who a limit counts, 7): the
// widget on the page hands the browser a token, single-use and valid five minutes, which the
// form sends as `cf-turnstile-response`, and Cloudflare tells the hub whether it holds. On only
// while TURNSTILE_SECRET_KEY is set (lib/join.ts).

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TIMEOUT_MS = 5_000
/** Cloudflare's tokens are at most this long. */
export const TOKEN_MAX = 2048
// Codes that are the hub's or Cloudflare's fault, never the visitor's: a wrong or missing
// secret, a request Cloudflare cannot read, an error of its own.
const NOT_THE_VISITORS = new Set([
  'missing-input-secret',
  'invalid-input-secret',
  'bad-request',
  'internal-error',
])

export type Verdict =
  | { outcome: 'ok' }
  | { outcome: 'refused'; codes: string[] }
  | { outcome: 'unavailable'; why: string }

type Fetch = typeof fetch
let fetcher: Fetch = (...args) => fetch(...args)

/** Replaces the HTTP client (tests); `undefined` restores `fetch`. */
export function setTurnstileFetch(next: Fetch | undefined): void {
  fetcher = next ?? ((...args) => fetch(...args))
}

/**
 * Whether the token holds, given by the widget to the visitor at `remoteip` (where Netlify
 * names one: Cloudflare takes it as one more sign). `refused` names Cloudflare's reasons, a
 * missing or overlong token's without asking; `unavailable` is whatever is not the visitor's
 * doing: Cloudflare cannot be reached, answers with an error, or refuses the secret.
 */
export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteip: string | null,
): Promise<Verdict> {
  if (!token) return { outcome: 'refused', codes: ['missing-input-response'] }
  if (token.length > TOKEN_MAX) return { outcome: 'refused', codes: ['invalid-input-response'] }
  const body = new URLSearchParams({ secret, response: token })
  if (remoteip) body.set('remoteip', remoteip)
  let answer: Response
  try {
    answer = await fetcher(SITEVERIFY, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    return { outcome: 'unavailable', why: error instanceof Error ? error.name : 'no answer' }
  }
  if (!answer.ok) return { outcome: 'unavailable', why: `HTTP ${answer.status}` }
  let result: { success?: unknown; 'error-codes'?: unknown }
  try {
    result = await answer.json()
  } catch {
    return { outcome: 'unavailable', why: 'an answer that is not JSON' }
  }
  if (result.success === true) return { outcome: 'ok' }
  const given = result['error-codes']
  const codes = Array.isArray(given)
    ? given.filter((code): code is string => typeof code === 'string')
    : []
  const ours = codes.filter((code) => NOT_THE_VISITORS.has(code))
  if (ours.length > 0) return { outcome: 'unavailable', why: ours.join(', ') }
  return { outcome: 'refused', codes }
}
