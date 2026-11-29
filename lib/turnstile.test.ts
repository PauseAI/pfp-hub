import { afterEach, describe, expect, it } from 'vitest'
import { setTurnstileFetch, TOKEN_MAX, verifyTurnstile } from './turnstile'

afterEach(() => setTurnstileFetch(undefined))

/** Cloudflare answering `answer`; gives how often it was asked. */
function cloudflare(answer: () => Promise<Response>) {
  const asked = { count: 0 }
  setTurnstileFetch(async () => {
    asked.count++
    return answer()
  })
  return asked
}

describe('a Turnstile token', () => {
  it('holds where Cloudflare says so', async () => {
    cloudflare(async () => Response.json({ success: true }))

    expect(await verifyTurnstile('s', 'token', null)).toEqual({ outcome: 'ok' })
  })

  it('is refused with Cloudflare’s reasons, where they are the visitor’s', async () => {
    cloudflare(async () =>
      Response.json({ success: false, 'error-codes': ['timeout-or-duplicate', 7] }),
    )

    expect(await verifyTurnstile('s', 'token', null)).toEqual({
      outcome: 'refused',
      codes: ['timeout-or-duplicate'],
    })
  })

  it('is refused without asking Cloudflare where it is missing or longer than any', async () => {
    const asked = cloudflare(async () => Response.json({ success: true }))

    expect(await verifyTurnstile('s', '', null)).toEqual({
      outcome: 'refused',
      codes: ['missing-input-response'],
    })
    expect(await verifyTurnstile('s', 'x'.repeat(TOKEN_MAX + 1), null)).toEqual({
      outcome: 'refused',
      codes: ['invalid-input-response'],
    })
    expect(asked.count).toBe(0)
  })

  it('cannot be told where Cloudflare fails, or refuses the secret rather than the token', async () => {
    const answers: (() => Promise<Response>)[] = [
      async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError')
      },
      async () => new Response('Bad gateway', { status: 502 }),
      async () => new Response('<html>', { status: 200 }),
      async () => Response.json({ success: false, 'error-codes': ['invalid-input-secret'] }),
      async () => Response.json({ success: false, 'error-codes': ['internal-error'] }),
    ]
    const verdicts = []
    for (const answer of answers) {
      cloudflare(answer)
      verdicts.push(await verifyTurnstile('s', 'token', null))
    }

    expect(verdicts).toEqual([
      { outcome: 'unavailable', why: 'TimeoutError' },
      { outcome: 'unavailable', why: 'HTTP 502' },
      { outcome: 'unavailable', why: 'an answer that is not JSON' },
      { outcome: 'unavailable', why: 'invalid-input-secret' },
      { outcome: 'unavailable', why: 'internal-error' },
    ])
  })
})
