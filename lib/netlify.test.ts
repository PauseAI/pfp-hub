import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { netlifySignature, SIGNING_SECRET } from '@/test/netlify'
import { signatureFault, visitorOf } from './netlify'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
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

describe('the website’s visitor', () => {
  const warned = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
  const named = (visitor: string, signature?: string) =>
    visitorOf(
      new Headers({
        'x-forwarded-for': '198.51.100.1',
        'x-nf-client-connection-ip': visitor,
        ...(signature === undefined ? {} : { 'x-nf-sign': signature }),
      }),
    )

  it('is whom Netlify names on a request it signed', () => {
    expect(named('203.0.113.7', netlifySignature())).toBe('203.0.113.7')
    expect(named('203.0.113.7:54321', netlifySignature())).toBe('203.0.113.7')
    expect(named('2001:db8:1:2:3:4:5:6', netlifySignature())).toBe('2001:db8:1:2::/64')
  })

  it('is nobody on a request without a signature, whomever it names', () => {
    const warn = warned()

    expect(named('203.0.113.7')).toBeNull()
    expect(named('203.0.113.7', '')).toBeNull()
    expect(visitorOf(new Headers())).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('is nobody on a request whose signature does not hold, and the log says why', () => {
    const warn = warned()

    expect(named('203.0.113.7', netlifySignature({ secret: 'a guess' }))).toBeNull()
    expect(named('203.0.113.7', netlifySignature({ expiresInSeconds: -5 }))).toBeNull()
    expect(named('203.0.113.7', 'garbage')).toBeNull()
    expect(named('203.0.113.7', `garbage, ${netlifySignature()}`)).toBeNull()
    expect(warn.mock.calls.map(([line]) => line)).toEqual([
      '[netlify] signature refused: forged',
      expect.stringMatching(/^\[netlify\] signature refused: expired [56] s ago$/),
      '[netlify] signature refused: not a JWS',
      '[netlify] signature refused: forged',
    ])
  })

  it('is one and the same for every signed request that names none', () => {
    const warn = warned()

    expect(named('not an address', netlifySignature())).toBe('unnamed')
    expect(visitorOf(new Headers({ 'x-nf-sign': netlifySignature() }))).toBe('unnamed')
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenLastCalledWith('[netlify] a signed request names no visitor')
  })
})
