import { describe, expect, it } from 'vitest'
import { callerOf } from './client-ip'

const peerOf = (forwarded: string) => callerOf(new Headers({ 'x-forwarded-for': forwarded })).peer

describe('callerOf', () => {
  it('takes the peer from the first address Railway forwards', () => {
    expect(peerOf('203.0.113.7')).toBe('203.0.113.7')
    expect(peerOf('203.0.113.7, 10.0.0.1')).toBe('203.0.113.7')
    expect(callerOf(new Headers({ 'x-real-ip': '203.0.113.9' })).peer).toBe('203.0.113.9')
    expect(callerOf(new Headers()).peer).toBe('unknown')
    expect(peerOf('not an address')).toBe('unknown')
  })

  it('takes the visitor from Netlify, if that is an address', () => {
    const through = (visitor: string) =>
      callerOf(
        new Headers({ 'x-forwarded-for': '198.51.100.1', 'x-nf-client-connection-ip': visitor }),
      )
    expect(through('203.0.113.7')).toEqual({ peer: '198.51.100.1', visitor: '203.0.113.7' })
    expect(through('203.0.113.7:54321').visitor).toBe('203.0.113.7')
    expect(through('203.0.113.7, 198.51.100.9').visitor).toBe('203.0.113.7')
    expect(through('not an address').visitor).toBeNull()
    expect(callerOf(new Headers({ 'x-forwarded-for': '198.51.100.1' })).visitor).toBeNull()
  })

  it('counts an IPv6 address by its /64, which one customer holds', () => {
    expect(peerOf('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64')
    expect(peerOf('2001:db8:1:2::9')).toBe('2001:db8:1:2::/64')
    expect(peerOf('2001:0DB8:0001:0002:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64')
    expect(peerOf('[2001:db8:1:2::9]:443')).toBe('2001:db8:1:2::/64')
    expect(peerOf('2001:db8:1:3::9')).toBe('2001:db8:1:3::/64')
    expect(peerOf('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(peerOf('::1')).toBe('0:0:0:0::/64')
    expect(peerOf('::ffff:203.0.113.7')).toBe('203.0.113.7')
  })
})
