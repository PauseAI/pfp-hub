import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { netlifySignature, SIGNING_SECRET } from '@/test/netlify'
import { signatureFault, signatureReport } from './netlify'

afterEach(() => {
  vi.useRealTimers()
  process.env.JOIN_SIGNING_SECRET = SIGNING_SECRET
})

const [header, claims, signature] = netlifySignature().split('.')
const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

describe('Netlify’s signature', () => {
  it('holds on a request Netlify signed with the secret', () => {
    expect(signatureFault(netlifySignature())).toBeNull()
  })

  it('holds until its expiry, and not from then on', () => {
    vi.useFakeTimers({ now: new Date('2026-11-11T16:00:00Z') })
    const token = netlifySignature({ expiresInSeconds: 30 })

    vi.advanceTimersByTime(29_000)
    expect(signatureFault(token)).toBeNull()
    vi.advanceTimersByTime(1_000)
    expect(signatureFault(token)).toBe('expired 0 s ago')
    vi.advanceTimersByTime(60_000)
    expect(signatureFault(token)).toBe('expired 60 s ago')
  })

  it('is forged when it was made with another secret', () => {
    expect(signatureFault(netlifySignature({ secret: 'a guess' }))).toBe('forged')
    expect(signatureFault(netlifySignature({ secret: '' }))).toBe('forged')
  })

  it('is forged when its claims were changed after signing', () => {
    const later = part({ deploy_context: 'production', exp: 9_999_999_999, iss: 'netlify' })

    expect(signatureFault(`${header}.${later}.${signature}`)).toBe('forged')
  })

  it('is forged when its header asks for no signature or another algorithm', () => {
    expect(signatureFault(`${part({ alg: 'none' })}.${claims}.`)).toBe('forged')
    expect(signatureFault(`${part({ alg: 'none' })}.${claims}.${signature}`)).toBe('forged')
    // Only HMAC-SHA256 is ever computed: what the header names changes nothing.
    expect(signatureFault(netlifySignature({ header: { alg: 'HS512' } }))).toBeNull()
  })

  it.each([
    ['', 'not a JWS'],
    ['garbage', 'not a JWS'],
    ['a.b', 'not a JWS'],
    ['a.b.c.d', 'not a JWS'],
    ['..', 'forged'],
    [`${header}.${claims}.${signature}x`, 'forged'],
    [`${header}.${claims}.${signature.slice(0, -2)}`, 'forged'],
    [`${header}.${claims}.`, 'forged'],
  ])('refuses %o: %s', (token, fault) => {
    expect(signatureFault(token)).toBe(fault)
  })

  it('refuses what Netlify signed without an expiry', () => {
    const sign = (claims: string) =>
      `${header}.${claims}.${createHmac('sha256', SIGNING_SECRET).update(`${header}.${claims}`).digest('base64url')}`

    expect(signatureFault(sign(part({ iss: 'netlify' })))).toBe('no expiry')
    expect(signatureFault(sign(part({ exp: '9999999999' })))).toBe('no expiry')
    expect(signatureFault(sign(part(null)))).toBe('no expiry')
    expect(signatureFault(sign('bm90IEpTT04'))).toBe('no expiry')
  })

  it('cannot hold while the hub has no secret', () => {
    delete process.env.JOIN_SIGNING_SECRET

    expect(signatureFault(netlifySignature())).toBe('JOIN_SIGNING_SECRET is not set')
    expect(signatureFault(netlifySignature({ secret: '' }))).toBe('JOIN_SIGNING_SECRET is not set')
  })
})

describe('what the log says of a request’s signature', () => {
  const report = (token?: string) =>
    signatureReport(new Headers(token === undefined ? {} : { 'x-nf-sign': token }))

  it('names the deploy context and the time left of one that holds', () => {
    expect(report(netlifySignature({ expiresInSeconds: 30 }))).toMatch(
      /^signed \(production, (29|30) s left\)$/,
    )
  })

  it('says unsigned where there is none', () => {
    expect(report()).toBe('unsigned')
    expect(report('')).toBe('unsigned')
  })

  it('says why one is refused, and what it claimed', () => {
    expect(report(netlifySignature({ secret: 'a guess' }))).toMatch(
      /^signature refused: forged \{"alg":"HS256","claims":\{"deploy_context":"production","exp":\d+,/,
    )
    expect(report(netlifySignature({ expiresInSeconds: -5 }))).toMatch(
      /^signature refused: expired [56] s ago /,
    )
  })

  it('never throws, and writes nothing into the log but one line of limited length', () => {
    const long = part({ line: 'first\nsecond', note: 'x'.repeat(5000) })

    for (const token of ['garbage', '..', 'bnVsbA.bnVsbA.x', `${long}.${long}.x`]) {
      const line = report(token)
      expect(line).toMatch(/^signature refused: /)
      expect(line).not.toContain('\n')
      expect(line.length).toBeLessThan(400)
    }
  })
})
